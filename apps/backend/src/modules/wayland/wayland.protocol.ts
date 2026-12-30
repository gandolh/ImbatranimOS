/**
 * The control socket between the backend and the Wayland host, TypeScript
 * side. `apps/wayland-host/PROTOCOL.md` describes it once for both sides, and
 * the fixtures in `apps/wayland-host/protocol-fixtures/` are written by the
 * Rust encoder and read by this file's tests.
 *
 * Every message is a little-endian `u32` length of what follows, a kind byte,
 * then the payload: JSON (kind 1) either way, or from the host a frame (kind
 * 2) or a sound packet (kind 3), each a length-prefixed session id followed by
 * the body the WebSocket carries after its own kind byte.
 */

export const KIND_JSON = 1;
export const KIND_FRAME = 2;
export const KIND_AUDIO = 3;

/** A WebSocket binary message starts with one of these, then the body. */
export const WS_KIND_FRAME = 2;
export const WS_KIND_AUDIO = 3;

/** Refuse anything larger, as the host does. */
export const MAX_MESSAGE = 64 * 1024 * 1024;

export const PROTOCOL_VERSION = 10;

const SESSION_ID = /^[A-Za-z0-9_-]{16,64}$/;

export function isValidSessionId(id: unknown): id is string {
  return typeof id === "string" && SESSION_ID.test(id);
}

/**
 * The optional encodings a tab may say it draws: `vp8`, a window's video
 * region as a stream (the host's `ENC_VP8`), and `copy`, a scroll as a move of
 * pixels the tab already has (`ENC_COPY`). Anything else in the tab's list is
 * dropped.
 */
export const TAB_CODECS = ["vp8", "copy"] as const;
export type TabCodec = (typeof TAB_CODECS)[number];

/** Backend → host. */
export type HostInbound =
  | {
      type: "session_open";
      session: string;
      width: number;
      height: number;
      /** The tab's devicePixelRatio; the output's scale is its ceiling. */
      ratio: number;
      /** The optional encodings the tab draws (`TAB_CODECS`); without `vp8`, video goes as JPEG. */
      codecs: TabCodec[];
    }
  | { type: "session_close"; session: string }
  | {
      type: "output";
      session: string;
      width: number;
      height: number;
      ratio: number;
    }
  | { type: "frame_ack"; session: string; toplevel: number }
  | { type: "focus"; session: string; toplevel: number | null }
  | {
      type: "pointer_motion";
      session: string;
      toplevel: number;
      x: number;
      y: number;
    }
  | {
      type: "pointer_button";
      session: string;
      toplevel: number;
      button: number;
      pressed: boolean;
    }
  | {
      type: "pointer_axis";
      session: string;
      toplevel: number;
      dx: number;
      dy: number;
      v120x: number;
      v120y: number;
      wheel: boolean;
    }
  | { type: "pointer_leave"; session: string }
  | { type: "key"; session: string; keycode: number; pressed: boolean }
  | {
      type: "configure";
      session: string;
      toplevel: number;
      width: number;
      height: number;
      maximized: boolean;
      fullscreen: boolean;
    }
  | { type: "close"; session: string; toplevel: number }
  | {
      type: "position";
      session: string;
      toplevel: number;
      x: number;
      y: number;
    }
  | { type: "press_outside"; session: string }
  | { type: "resync"; session: string; codecs: TabCodec[] }
  | { type: "keyframe"; session: string; toplevel: number }
  | { type: "freeze"; session: string; frozen: boolean }
  | { type: "visibility"; session: string; visible: boolean }
  | { type: "keyboard_layout"; session: string; layout: "us" | "ro" }
  | {
      type: "toplevel_visible";
      session: string;
      toplevel: number;
      visible: boolean;
    }
  | { type: "clipboard"; session: string; text: string }
  | TextEditMessage;

/**
 * The tab's hidden input changed the text of the field with text-input focus
 * in `toplevel`. Each part is optional; the app gets them with one `done`.
 * Offsets and lengths are UTF-8 bytes.
 */
export type TextEditMessage = {
  type: "text_edit";
  session: string;
  toplevel: number;
  /** Bytes to delete before and after the cursor, outside the selection. */
  delete?: { before: number; after: number };
  /** Text inserted at the cursor, replacing the selection. */
  commit?: string;
  /** Text being composed, shown at the cursor; its cursor, -1 for none. */
  preedit?: { text: string; cursor_begin?: number; cursor_end?: number };
};

/**
 * The text field with text-input focus, as its app last committed it. Its
 * text stays on the session's socket and is never logged.
 */
export type TextInputMessage = {
  type: "text_input";
  session: string;
  toplevel: number;
  enabled: boolean;
  /** The text-input-v3 purpose: `normal`, `email`, `url`, `phone`... */
  purpose: string;
  /** Content hints by name: `multiline`, `sensitive_data`... */
  hints: string[];
  /** The text around the cursor, or null when the app doesn't say. */
  text: string | null;
  /** Byte offsets in `text`. */
  cursor: number;
  anchor: number;
  /** The cursor's rectangle in the toplevel's surface coordinates. */
  rect: { x: number; y: number; width: number; height: number } | null;
  cause: "input_method" | "other";
};

/** Host → backend, JSON kind. */
export type HostOutbound =
  | { type: "hello"; version: number }
  | {
      type: "session_ready";
      session: string;
      display: string;
      /** The X display reserved for the session's X11 apps, or null. */
      x11_display: number | null;
    }
  | { type: "session_failed"; session: string; reason: string }
  | ToplevelMessage
  | RespondingMessage
  | PopupMessage
  | { type: "clients"; session: string; pids: number[] }
  | { type: "cursor"; session: string; name: string; image?: CursorImage }
  | {
      type: "request";
      session: string;
      toplevel: number;
      action: string;
      edges?: string;
    }
  | { type: "clipboard"; session: string; text: string }
  | KeepAwakeMessage
  | TextInputMessage;

/**
 * A cursor an app drew itself, which the tab shows as a CSS cursor (the
 * message's `name` is then `default`, the fallback).
 */
export type CursorImage = {
  /** A PNG, straight alpha, in base64. */
  png: string;
  /** Its size in image pixels, at most 128 each way. */
  width: number;
  height: number;
  /** Image pixels per CSS pixel: the scale the app drew it at. */
  scale: number;
  /** The hotspot in CSS pixels from the image's top-left. */
  hotspot_x: number;
  hotspot_y: number;
};

export type ToplevelMessage =
  | {
      type: "toplevel_created" | "toplevel_updated";
      session: string;
      toplevel: number;
      /** The app's process, 0 when the host doesn't know it. */
      pid: number;
      parent: number | null;
      modal: boolean;
      /** The id the app was started with, empty when unknown. Only `toplevel_created` has it. */
      launch?: string;
      title: string;
      app_id: string;
      /** The image's size in surface coordinates (CSS pixels). */
      width: number;
      height: number;
      /** Image pixels per surface coordinate. */
      scale: number;
      geometry: { x: number; y: number; width: number; height: number };
      decorations: "server" | "client";
      min_width: number;
      min_height: number;
      max_width: number;
      max_height: number;
    }
  | { type: "toplevel_destroyed"; session: string; toplevel: number };

/**
 * The app of a window whose × was pressed didn't answer the host within five
 * seconds (`false`), or did after all (`true`). An app that answers in time
 * brings no message.
 */
export type RespondingMessage = { type: "responding"; session: string; toplevel: number; responding: boolean };

/**
 * Whether an app with a window in sight asks to keep the screen on, as a video player does while it plays. The host
 * sends it when the answer changes, and a tab starts from `false`.
 */
export type KeepAwakeMessage = { type: "keep_awake"; session: string; on: boolean };

/**
 * A menu, dropdown or tooltip. Its id shares the toplevels' id space, so
 * frames, acks and pointer input name it the same way.
 */
export type PopupMessage =
  | {
      type: "popup_created" | "popup_updated";
      session: string;
      popup: number;
      parent: number;
      x: number;
      y: number;
      width: number;
      height: number;
      scale: number;
      geometry: { x: number; y: number; width: number; height: number };
      grab: boolean;
    }
  | { type: "popup_destroyed"; session: string; popup: number };

export type Decoded =
  | { kind: "json"; message: HostOutbound }
  | { kind: "frame"; session: string; body: Buffer }
  | { kind: "audio"; session: string; body: Buffer };

export function encodeJson(message: HostInbound): Buffer {
  const json = Buffer.from(JSON.stringify(message), "utf8");
  const head = Buffer.alloc(5);
  head.writeUInt32LE(json.length + 1, 0);
  head.writeUInt8(KIND_JSON, 4);
  return Buffer.concat([head, json]);
}

export class ProtocolError extends Error {}

/**
 * Splits a byte stream into messages as they arrive. Throws
 * {@link ProtocolError} on anything malformed; the caller drops the
 * connection, since a stream that lost its framing can't be resynchronized.
 */
export class Decoder {
  private chunks: Buffer[] = [];
  private buffered = 0;

  push(chunk: Buffer): Decoded[] {
    this.chunks.push(chunk);
    this.buffered += chunk.length;
    const out: Decoded[] = [];
    for (;;) {
      if (this.buffered < 4) break;
      const head = this.peek(4);
      const len = head.readUInt32LE(0);
      if (len === 0) throw new ProtocolError("empty message");
      if (len > MAX_MESSAGE) throw new ProtocolError(`message too large: ${len}`);
      if (this.buffered < 4 + len) break;
      const message = this.take(4 + len).subarray(4);
      out.push(decodeMessage(message));
    }
    return out;
  }

  private peek(n: number): Buffer {
    if (this.chunks[0].length >= n) return this.chunks[0].subarray(0, n);
    const all = Buffer.concat(this.chunks);
    this.chunks = [all];
    return all.subarray(0, n);
  }

  private take(n: number): Buffer {
    const all = this.chunks.length === 1 ? this.chunks[0] : Buffer.concat(this.chunks);
    const taken = all.subarray(0, n);
    const rest = all.subarray(n);
    this.chunks = rest.length > 0 ? [rest] : [];
    this.buffered = rest.length;
    return taken;
  }
}

function decodeMessage(message: Buffer): Decoded {
  const kind = message[0];
  const payload = message.subarray(1);
  if (kind === KIND_JSON) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(payload.toString("utf8"));
    } catch {
      throw new ProtocolError("bad JSON");
    }
    if (!parsed || typeof parsed !== "object" || typeof (parsed as { type?: unknown }).type !== "string") {
      throw new ProtocolError("JSON message without a type");
    }
    return { kind: "json", message: parsed as HostOutbound };
  }
  if (kind === KIND_FRAME || kind === KIND_AUDIO) {
    const what = kind === KIND_FRAME ? "frame" : "audio";
    if (payload.length < 1) throw new ProtocolError(`${what} without a session`);
    const sidLen = payload[0];
    if (payload.length < 1 + sidLen + (kind === KIND_FRAME ? 14 : 5)) throw new ProtocolError(`short ${what}`);
    const session = payload.subarray(1, 1 + sidLen).toString("ascii");
    const body = Buffer.from(payload.subarray(1 + sidLen));
    return kind === KIND_FRAME ? { kind: "frame", session, body } : { kind: "audio", session, body };
  }
  throw new ProtocolError(`unknown kind ${kind}`);
}

/** The window (toplevel or popup) a frame body is for (its first field). */
export function frameToplevel(body: Buffer): number {
  return body.readUInt32LE(0);
}
