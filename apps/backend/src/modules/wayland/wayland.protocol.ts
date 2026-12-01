export const KIND_JSON = 1;
export const KIND_FRAME = 2;
export const KIND_AUDIO = 3;

export const WS_KIND_FRAME = 2;
export const WS_KIND_AUDIO = 3;

export const MAX_MESSAGE = 64 * 1024 * 1024;

export const PROTOCOL_VERSION = 10;

const SESSION_ID = /^[A-Za-z0-9_-]{16,64}$/;

export function isValidSessionId(id: unknown): id is string {
  return typeof id === "string" && SESSION_ID.test(id);
}

export const TAB_CODECS = ["vp8", "copy"] as const;
export type TabCodec = (typeof TAB_CODECS)[number];

export type HostInbound =
  | {
      type: "session_open";
      session: string;
      width: number;
      height: number;
      ratio: number;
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

export type TextEditMessage = {
  type: "text_edit";
  session: string;
  toplevel: number;
  delete?: { before: number; after: number };
  commit?: string;
  preedit?: { text: string; cursor_begin?: number; cursor_end?: number };
};

export type TextInputMessage = {
  type: "text_input";
  session: string;
  toplevel: number;
  enabled: boolean;
  purpose: string;
  hints: string[];
  text: string | null;
  cursor: number;
  anchor: number;
  rect: { x: number; y: number; width: number; height: number } | null;
  cause: "input_method" | "other";
};

export type HostOutbound =
  | { type: "hello"; version: number }
  | {
      type: "session_ready";
      session: string;
      display: string;
      x11_display: number | null;
    }
  | { type: "session_failed"; session: string; reason: string }
  | ToplevelMessage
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
  | TextInputMessage;

export type CursorImage = {
  png: string;
  width: number;
  height: number;
  scale: number;
  hotspot_x: number;
  hotspot_y: number;
};

export type ToplevelMessage =
  | {
      type: "toplevel_created" | "toplevel_updated";
      session: string;
      toplevel: number;
      title: string;
      app_id: string;
      width: number;
      height: number;
      scale: number;
      geometry: { x: number; y: number; width: number; height: number };
      decorations: "server" | "client";
      min_width: number;
      min_height: number;
      max_width: number;
      max_height: number;
    }
  | { type: "toplevel_destroyed"; session: string; toplevel: number };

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

export function frameToplevel(body: Buffer): number {
  return body.readUInt32LE(0);
}
