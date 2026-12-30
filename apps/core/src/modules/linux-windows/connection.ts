import { desktopSessionId, renewDesktopSessionId } from "@imbatranim/ui";
import {
  taskbarHeight,
  dropLinuxPlaces,
  fullScreenArea,
  keepLinuxPlaces,
  takeLinuxPlace,
  titleBarHeight,
  topVisibleWindowId,
  useWindowStore,
} from "../../shared/store/windowStore";
import { isSignedOut, useAuthStore } from "../auth/store/authStore";
import { useLinuxAppsPrefs } from "../../shared/store/keyboardLayout";
import { busyElsewhere, launchOf, served, watchPresses } from "./launches";
import { LINUX_APP_PREFIX, linuxWindowChrome, NAMELESS_LINUX_APP } from "./kind";
import { decodableVideoCodecs, OPTIONAL_ENCODINGS, paintFrame, parseFrame, VideoStreams } from "./frames";
import { streamStats, useStreamStatsSwitch } from "./streamStats";
import { linuxClipboard } from "./clipboard";
import { cursorCss, type LinuxCursorImage } from "./cursor";
import { linuxSound } from "./sound";
import { KeepAwake } from "./keepAwake";
import { soundGain, useSoundStore } from "../../shared/store/soundStore";
import { LinuxFileDialogs, type FileDialogAsk } from "./fileDialogs";
import { LinuxNotifications, type KeptNotification, type LinuxNotification } from "./linuxNotifications";
import { coveredWindows, WINDOW_CORNER_PX } from "./covered";
import { PAGE_ID } from "../../shared/lib/desktopLayout";
import {
  canvasFor,
  dropAllCanvases,
  dropCanvas,
  noteLinuxFrame,
  setCoveredLook,
  setLinuxSender,
  useLinuxWindowsStore,
  windowForToplevel,
  type Geometry,
  type LinuxTextInput,
  type LinuxToplevel,
} from "./linuxWindowsStore";

const CLOSE_REVOKED = 4401;
const CLOSE_SESSION_IN_USE = 4409;
const CLOSE_UNAVAILABLE = 4503;

const RETRY_MAX_MS = 30_000;
const UNAVAILABLE_RETRY_MS = 5 * 60_000;
const VIEWPORT_DEBOUNCE_MS = 250;
/** A window that came to lie wholly behind others is hidden from the host this long after. */
const COVER_HIDE_MS = 500;
/**
 * A look at the covered windows. The host sends each one whole first and the
 * app draws what it held back; the idle check then counts the frames of the
 * last three seconds, so the first second of a look counts for nothing.
 */
const LOOK_MS = 4000;

type ToplevelMessage = {
  type: "toplevel_created" | "toplevel_updated";
  toplevel: number;
  pid: number;
  parent: number | null;
  modal: boolean;
  /** The id the app was started with, on `toplevel_created` only. */
  launch?: string;
  title: string;
  app_id: string;
  width: number;
  height: number;
  scale: number;
  geometry: Geometry;
  decorations: "server" | "client";
  min_width: number;
  min_height: number;
  max_width: number;
  max_height: number;
};
type PopupMessage = {
  type: "popup_created" | "popup_updated";
  popup: number;
  parent: number;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  geometry: Geometry;
  grab: boolean;
};
type ServerMessage =
  | ToplevelMessage
  | PopupMessage
  | { type: "popup_destroyed"; popup: number }
  | { type: "toplevel_destroyed"; toplevel: number }
  | { type: "responding"; toplevel: number; responding: boolean }
  | { type: "cursor"; name: string; image?: LinuxCursorImage }
  | { type: "request"; toplevel: number; action: string; edges?: string }
  | { type: "unavailable"; reason: string }
  | { type: "session"; resumed: boolean }
  | { type: "clipboard"; text: string }
  | { type: "keep_awake"; on: boolean }
  | ({ type: "notification" } & LinuxNotification)
  | { type: "notification_close"; id: number }
  | { type: "kept_notifications"; items: KeptNotification[] }
  | { type: "file_dialog"; id: number; ask: FileDialogAsk | null }
  | { type: "app_stopped"; app: string; reason: "memory"; number?: number }
  | ({ type: "text_input" } & LinuxTextInput);

type Viewport = { width: number; height: number; ratio: number };

function viewport(): Viewport {
  return {
    width: Math.max(1, window.innerWidth),
    height: Math.max(1, window.innerHeight - taskbarHeight()),
    ratio: window.devicePixelRatio || 1,
  };
}

/**
 * As the Terminal's socket URL: beside the API, ws or wss to match. The query
 * carries the video codecs the tab decodes; without them a playing video's
 * region comes as JPEG.
 */
export function buildWaylandUrl(
  session: string,
  size: Viewport,
  codecs: readonly string[] = [],
  page?: string,
): string {
  const query =
    `?session=${encodeURIComponent(session)}&width=${size.width}&height=${size.height}` +
    `&ratio=${size.ratio}` +
    (codecs.length > 0 ? `&codecs=${codecs.join(",")}` : "") +
    (page === undefined ? "" : `&tab=${page}`);
  const base = import.meta.env.VITE_API_URL as string | undefined;
  if (base) {
    const u = new URL(base, window.location.href);
    const scheme = u.protocol === "https:" ? "wss:" : "ws:";
    return `${scheme}//${u.host}${u.pathname.replace(/\/+$/, "")}/wayland${query}`;
  }
  const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${window.location.host}/api/wayland${query}`;
}

function shape(m: ToplevelMessage): Omit<LinuxToplevel, "windowId" | "toplevel"> {
  return {
    pid: m.pid ?? 0,
    parent: m.parent ?? null,
    modal: m.modal ?? false,
    title: m.title || m.app_id || "Linux app",
    appId: m.app_id,
    width: m.width,
    height: m.height,
    scale: m.scale || 1,
    geometry: m.geometry,
    decorations: m.decorations,
    min: { width: m.min_width, height: m.min_height },
    max: { width: m.max_width, height: m.max_height },
  };
}

/**
 * This tab's Linux windows socket: opens an OS window for each toplevel the
 * host announces, paints its frames, passes input back, and closes the window
 * when the toplevel goes. One per tab, started once the desktop is signed in.
 *
 * When it drops, the windows go; the backend keeps the session and its apps
 * for a while, so the reconnect (or a reload, which keeps the session id)
 * gets them back. It also says when the cover screen is up (the apps freeze),
 * when the tab is hidden, and which windows nobody can see (they go quiet).
 */
export class LinuxWindowsConnection {
  private ws: WebSocket | null = null;
  private stopped = true;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retries = 0;
  private renewedOnce = false;
  private viewportTimer: ReturnType<typeof setTimeout> | null = null;
  /** One paint at a time per toplevel, so frames land in order. */
  private unwatchPresses: (() => void) | null = null;
  /** The toplevels that are dialogs, or were one when their window went. */
  private dialogs = new Set<number>();
  private painting = new Map<number, Promise<void>>();
  /**
   * Each window's VP8 decoder; a lost one asks the host for a keyframe, and
   * decoders that keep failing switch the tab to JPEG.
   */
  private readonly videos = new VideoStreams(
    (toplevel) => this.send({ type: "keyframe", toplevel }),
    () => this.fallBackToJpeg(),
  );
  /** This tab's VP8 decoding kept failing: it connects without it from now on. */
  private videoOff = false;
  private unsubscribeWindows: (() => void) | null = null;
  /** The toplevel the host was last told has keyboard focus. */
  private focused: number | null = null;
  /** Whether each toplevel's OS window shows, as the host was last told. */
  private shown = new Map<number, boolean>();
  /** Covered toplevels the host still draws: each is hidden when its timer runs out. */
  private hiding = new Map<number, ReturnType<typeof setTimeout>>();
  /** Covered toplevels the host was told to hide. */
  private quiet = new Set<number>();
  /** Ends the look at the quiet toplevels, while one runs. */
  private look: ReturnType<typeof setTimeout> | undefined;
  private unsubscribeLinux: (() => void) | null = null;
  private unsubscribeAuth: (() => void) | null = null;
  private unsubscribeLayout: (() => void) | null = null;
  private unsubscribeSound: (() => void) | null = null;
  /** The desktop session the socket is for: with a toplevel's id, a window's key. */
  private session = "";
  /**
   * The backend said this socket took back a running session (a reload or a
   * reconnect inside its grace): the windows it announces until the host's
   * resync is over are ones the tab had, and go back to their kept places.
   */
  private resuming = false;
  /** The session's Linux apps' notifications, as OS notifications. */
  private notifications: LinuxNotifications | null = null;
  /** The files the session's Linux apps ask for. */
  private readonly fileDialogs = new LinuxFileDialogs((m) => this.send(m));
  /** The screen, while an app asks to keep it on. */
  private readonly keepAwake = new KeepAwake();

  /** Browsers let a page make sound after a gesture: a press or a key does it. */
  private readonly onGesture = () => linuxSound.unlock();

  private readonly onVisibility = () => {
    this.send({ type: "visibility", visible: document.visibilityState !== "hidden" });
  };

  /**
   * A press outside every Linux window takes the keyboard from their apps,
   * as a click elsewhere does on any desktop, so their open menus close. A
   * press in a Linux window goes to its app, which closes its own menus.
   */
  private readonly onPressAnywhere = (e: PointerEvent) => {
    const popups = Object.values(useLinuxWindowsStore.getState().popups);
    if (popups.length === 0) return;
    const target = e.target as Element | null;
    if (target?.closest?.("[data-linux-popup], [data-linux-window]")) return;
    this.send({ type: "press_outside" });
  };

  /**
   * Matches the devicePixelRatio the tab is at. It changes when the window
   * moves to another screen (no resize event) or the page zooms; the viewport
   * then goes again with the new ratio, and the query follows the new one.
   */
  private ratioQuery: MediaQueryList | null = null;

  private watchRatio(): void {
    this.ratioQuery?.removeEventListener("change", this.onRatioChange);
    this.ratioQuery = null;
    if (this.stopped || typeof window.matchMedia !== "function") return;
    this.ratioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.ratioQuery.addEventListener("change", this.onRatioChange);
  }

  private readonly onRatioChange = () => {
    this.watchRatio();
    this.onResize();
  };

  private readonly onResize = () => {
    if (this.viewportTimer) clearTimeout(this.viewportTimer);
    this.viewportTimer = setTimeout(() => {
      this.send({ type: "viewport", ...viewport() });
    }, VIEWPORT_DEBOUNCE_MS);
  };

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    window.addEventListener("resize", this.onResize);
    this.watchRatio();
    document.addEventListener("pointerdown", this.onPressAnywhere, true);
    document.addEventListener("pointerdown", this.onGesture, true);
    document.addEventListener("keydown", this.onGesture, true);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.unwatchPresses = watchPresses();
    this.unsubscribeWindows = useWindowStore.subscribe(() => {
      this.syncFocus();
      this.syncShown();
    });
    this.unsubscribeLinux = useLinuxWindowsStore.subscribe((s, prev) => {
      if (s.popups !== prev.popups || s.dragged !== prev.dragged) this.syncShown();
    });
    setCoveredLook(() => this.lookAtQuiet());
    this.unsubscribeAuth = useAuthStore.subscribe((s, prev) => {
      if (s.locked !== prev.locked) this.send({ type: "cover", covered: s.locked });
      if (s.authenticated && !prev.authenticated) this.signedIn();
    });
    this.unsubscribeLayout = useLinuxAppsPrefs.subscribe((s, prev) => {
      if (s.keyboardLayout !== prev.keyboardLayout) this.sendLayout();
    });
    linuxSound.setVolume(soundGain(useSoundStore.getState()));
    this.unsubscribeSound = useSoundStore.subscribe((s) => linuxSound.setVolume(soundGain(s)));
    setLinuxSender((m) => this.send(m));
    this.notifications = new LinuxNotifications((m) => this.send(m));
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    window.removeEventListener("resize", this.onResize);
    this.watchRatio();
    document.removeEventListener("pointerdown", this.onPressAnywhere, true);
    document.removeEventListener("pointerdown", this.onGesture, true);
    document.removeEventListener("keydown", this.onGesture, true);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.unwatchPresses?.();
    this.unwatchPresses = null;
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
    this.unsubscribeLayout?.();
    this.unsubscribeLayout = null;
    this.unsubscribeSound?.();
    this.unsubscribeSound = null;
    this.unsubscribeWindows?.();
    this.unsubscribeWindows = null;
    this.unsubscribeLinux?.();
    this.unsubscribeLinux = null;
    setCoveredLook(null);
    setLinuxSender(null);
    this.notifications?.dispose();
    this.notifications = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.viewportTimer) clearTimeout(this.viewportTimer);
    const ws = this.ws;
    this.ws = null;
    ws?.close(1000, "stopped");
    linuxSound.dispose();
    this.closeAllWindows();
  }

  private connect(): void {
    if (this.stopped) return;
    if (this.videoOff || typeof VideoDecoder === "undefined") this.open([]);
    else void decodableVideoCodecs().then((codecs) => this.open(codecs));
  }

  private open(codecs: string[]): void {
    if (this.stopped || this.ws) return;
    this.session = desktopSessionId();
    this.resuming = false;
    const ws = new WebSocket(
      buildWaylandUrl(this.session, viewport(), [...(this.videoOff ? [] : codecs), ...OPTIONAL_ENCODINGS], PAGE_ID),
    );
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    ws.onopen = () => {
      this.retries = 0;
      this.focused = null;
      this.startFromShown();
      this.send({ type: "cover", covered: useAuthStore.getState().locked });
      this.onVisibility();
      this.sendLayout();
    };
    ws.onmessage = (ev: MessageEvent<ArrayBuffer | string>) => this.onMessage(ev.data);
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      linuxSound.reset();
      this.closeAllWindows();
      this.scheduleReconnect(ev.code);
      useLinuxWindowsStore.setState({ connected: false });
    };
  }

  /**
   * The tab said it decodes VP8, and its decoders keep failing (a phone's,
   * most likely): connect again without it. The backend takes the session
   * back as after a reload, the windows go back where they were, and the
   * host, told the tab has no codecs, sends their video regions as JPEG for
   * as long as the page lasts.
   */
  private fallBackToJpeg(): void {
    if (this.videoOff) return;
    this.videoOff = true;
    const ws = this.ws;
    if (!ws || this.stopped) return;
    this.ws = null;
    ws.close(1000, "video-fallback");
    linuxSound.reset();
    this.closeAllWindows();
    this.open([]);
  }

  private scheduleReconnect(code: number): void {
    if (this.stopped) return;
    let delay: number;
    if (code === CLOSE_SESSION_IN_USE && !this.renewedOnce) {
      renewDesktopSessionId();
      this.renewedOnce = true;
      delay = 0;
    } else if (code === CLOSE_UNAVAILABLE) {
      delay = UNAVAILABLE_RETRY_MS;
    } else if (code === CLOSE_REVOKED) {
      delay = RETRY_MAX_MS;
    } else {
      delay = Math.min(RETRY_MAX_MS, 1000 * 2 ** this.retries);
      this.retries++;
    }
    // A signed-out page would only be refused: it waits for signedIn. Asked when the try
    // is due, since a page often learns of its sign-out after its socket has gone.
    this.retryTimer = setTimeout(() => {
      if (!isSignedOut()) this.connect();
    }, delay);
  }

  /** A sign-in with no socket: one try at once, and the pauses start again from the shortest. */
  private signedIn(): void {
    if (this.ws) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retries = 0;
    this.connect();
  }

  /** The keyboard layout the owner chose for Linux apps. */
  private sendLayout(): void {
    this.send({ type: "keyboard_layout", layout: useLinuxAppsPrefs.getState().keyboardLayout });
  }

  private send(message: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  /**
   * Tell the host which toplevels nobody can see, so that it stops drawing and
   * sending them: minimized, on another workspace, or wholly behind other
   * windows (covered.ts). The first two are told at once, as is every window
   * that can be seen again. A covered window is told after COVER_HIDE_MS: a
   * window opens over it with a fade, and one in passing should cost nothing.
   */
  private syncShown(): void {
    const { windows, activeWorkspace } = useWindowStore.getState();
    const { byWindow, popups, dragged } = useLinuxWindowsStore.getState();
    const toplevels = Object.values(byWindow);
    if (toplevels.length === 0) return;
    const withPopup = new Set(Object.values(popups).map((p) => p.parent));
    const covered = coveredWindows(
      windows.map((w) => {
        const linux = byWindow[w.id];
        const { position, size } = w.fullScreen ? fullScreenArea() : w;
        return {
          id: w.id,
          ...position,
          ...size,
          zIndex: w.zIndex,
          workspace: w.workspaceId,
          minimised: !w.isVisible,
          floating: !w.fullScreen && !w.isMaximized && !w.snapState,
          dragged: dragged.includes(w.id),
          popup: linux !== undefined && withPopup.has(linux.toplevel),
        };
      }),
      activeWorkspace,
      WINDOW_CORNER_PX,
    );
    for (const t of toplevels) {
      const win = windows.find((w) => w.id === t.windowId);
      if (!win) continue;
      if (covered.has(win.id)) {
        this.cover(t.toplevel);
        continue;
      }
      this.uncover(t.toplevel);
      this.tell(t.toplevel, win.isVisible && win.workspaceId === activeWorkspace);
    }
  }

  /** The host shows every window until told otherwise, so a first "shown" needs no message. */
  private tell(toplevel: number, shown: boolean): void {
    if (this.shown.get(toplevel) === shown) return;
    const first = !this.shown.has(toplevel);
    this.shown.set(toplevel, shown);
    if (first && shown) return;
    this.send({ type: "toplevel_visible", toplevel, visible: shown });
  }

  /**
   * A toplevel is covered. One the host draws is hidden in COVER_HIDE_MS. One
   * it has hidden already (it was minimized or on another workspace, and comes
   * back behind other windows) stays hidden.
   */
  private cover(toplevel: number): void {
    if (this.quiet.has(toplevel) || this.hiding.has(toplevel)) return;
    if (this.shown.get(toplevel) === false) {
      this.quiet.add(toplevel);
      return;
    }
    this.hiding.set(
      toplevel,
      setTimeout(() => {
        this.hiding.delete(toplevel);
        this.quiet.add(toplevel);
        this.tell(toplevel, false);
      }, COVER_HIDE_MS),
    );
  }

  /** A toplevel is no longer covered: a hide that was pending goes, and a look goes on without it. */
  private uncover(toplevel: number): void {
    clearTimeout(this.hiding.get(toplevel));
    this.hiding.delete(toplevel);
    this.quiet.delete(toplevel);
  }

  /**
   * The idle check is about to cover the screen, which freezes the session's
   * apps, and a covered window that draws must hold it off as one in sight
   * does. So every quiet window is shown for LOOK_MS, and their frames count
   * like any other. Answers how long that takes, or null when there is
   * nothing to look at: no quiet window, a hidden tab, which gets no frames,
   * or a cover that is up already, behind which every app is frozen.
   */
  private lookAtQuiet(): number | null {
    if (this.quiet.size === 0 || document.visibilityState === "hidden" || useAuthStore.getState().locked) return null;
    clearTimeout(this.look);
    for (const toplevel of this.quiet) this.tell(toplevel, true);
    this.look = setTimeout(() => {
      for (const toplevel of this.quiet) this.tell(toplevel, false);
    }, LOOK_MS);
    return LOOK_MS;
  }

  /** A new socket: the host shows every window again and has no toplevel hidden. */
  private startFromShown(): void {
    this.shown.clear();
    for (const timer of this.hiding.values()) clearTimeout(timer);
    this.hiding.clear();
    clearTimeout(this.look);
    this.quiet.clear();
  }

  /** Tell the host which Linux window, if any, the window manager focused. */
  private syncFocus(): void {
    const top = topVisibleWindowId();
    const t = top ? useLinuxWindowsStore.getState().byWindow[top] : undefined;
    const next = t ? t.toplevel : null;
    if (next === this.focused) return;
    this.focused = next;
    this.send({ type: "focus", toplevel: next });
  }

  private onMessage(data: ArrayBuffer | string): void {
    if (typeof data !== "string") {
      if (linuxSound.receive(data)) return;
      const frame = parseFrame(data);
      if (!frame) return;
      noteLinuxFrame(frame.rects.reduce((sum, r) => sum + r.w * r.h, 0));
      const popup = useLinuxWindowsStore.getState().popups[frame.toplevel];
      const toplevel = popup ? undefined : windowForToplevel(frame.toplevel);
      if (!popup && !toplevel) return;
      const scale = (popup ?? toplevel)?.scale ?? 1;
      const canvas = canvasFor(frame.toplevel);
      const prev = this.painting.get(frame.toplevel) ?? Promise.resolve();
      const measure = useStreamStatsSwitch.getState().on;
      const next = prev
        .then(async () => {
          const start = measure ? performance.now() : 0;
          try {
            await paintFrame(canvas, frame, scale, this.videos);
          } finally {
            if (measure) streamStats.record(frame, performance.now() - start, performance.now());
          }
        })
        .catch(() => undefined);
      this.painting.set(frame.toplevel, next);
      return;
    }
    let m: ServerMessage;
    try {
      m = JSON.parse(data) as ServerMessage;
    } catch {
      return;
    }
    if (m.type === "toplevel_created") this.created(m);
    else if (m.type === "toplevel_updated") this.updated(m);
    else if (m.type === "toplevel_destroyed") this.destroyed(m.toplevel);
    else if (m.type === "responding") this.responding(m.toplevel, m.responding);
    else if (m.type === "popup_created" || m.type === "popup_updated") this.popup(m);
    else if (m.type === "popup_destroyed") this.popupGone(m.popup);
    else if (m.type === "session") {
      useLinuxWindowsStore.setState({ connected: true });
      this.sessionStarted(m.resumed);
    } else if (m.type === "cursor") {
      if (this.resuming) {
        this.resuming = false;
        dropLinuxPlaces();
      }
      useLinuxWindowsStore.getState().setCursor(cursorCss(m.name, m.image));
    } else if (m.type === "request") this.request(m.toplevel, m.action, m.edges);
    else if (m.type === "clipboard" && typeof m.text === "string") void linuxClipboard.fromLinux(m.text);
    else if (m.type === "keep_awake") this.keepAwake.set(m.on);
    else if (m.type === "notification") this.notifications?.show(m);
    else if (m.type === "notification_close") this.notifications?.close(m.id);
    else if (m.type === "kept_notifications") this.notifications?.takeKept(m.items);
    else if (m.type === "file_dialog") {
      if (m.ask) this.fileDialogs.show(m.id, m.ask);
      else this.fileDialogs.takeAway(m.id);
    } else if (m.type === "app_stopped") this.notifications?.stopped(m);
    else if (m.type === "text_input") this.textInput(m);
  }

  /**
   * The app's text field with text-input focus: its window's hidden input
   * follows it, for a phone's keyboard (hiddenTextInput.ts).
   */
  private textInput(m: { type: "text_input" } & LinuxTextInput): void {
    useLinuxWindowsStore.getState().setTextInput({
      toplevel: m.toplevel,
      enabled: m.enabled === true,
      purpose: typeof m.purpose === "string" ? m.purpose : "normal",
      hints: Array.isArray(m.hints) ? m.hints.filter((h) => typeof h === "string") : [],
      text: typeof m.text === "string" ? m.text : null,
      cursor: Number.isInteger(m.cursor) ? m.cursor : 0,
      anchor: Number.isInteger(m.anchor) ? m.anchor : 0,
      rect: m.rect ?? null,
      cause: m.cause === "other" ? "other" : "input_method",
    });
  }

  /** A fresh session has none of the windows the tab kept places for. */
  private sessionStarted(resumed: boolean): void {
    this.resuming = resumed;
    if (!resumed) this.notifications?.forget();
    if (!resumed) dropLinuxPlaces();
    this.notifications?.ready();
  }

  private created(m: ToplevelMessage): void {
    if (windowForToplevel(m.toplevel)) {
      this.updated(m);
      return;
    }
    const s = shape(m);
    const chrome = linuxWindowChrome(s.decorations === "server", titleBarHeight());
    const key = { session: this.session, toplevel: m.toplevel };
    const place = this.resuming ? takeLinuxPlace(key) : null;
    const parentId = s.parent === null ? undefined : windowForToplevel(s.parent)?.windowId;
    // A window that comes back after a reload has its place, and a dialog its window.
    const launch = this.resuming || parentId ? null : launchOf({ launch: m.launch ?? "", appId: m.app_id, pid: s.pid });
    const windows = useWindowStore.getState();
    const windowId = windows.openWindow(
      m.app_id ? LINUX_APP_PREFIX + m.app_id : NAMELESS_LINUX_APP,
      s.title,
      place?.size ?? {
        width: s.geometry.width + chrome.width,
        height: s.geometry.height + chrome.height,
      },
      { width: 120, height: 80 },
      place?.position,
      { parentId, modal: s.modal, workspaceId: launch?.workspaceId, behind: launch !== null && busyElsewhere(launch) },
    );
    if (launch) served(launch, windowId, s.pid);
    windows.adoptLinuxWindow(windowId, key, place);
    windows.registerCloseGuard(windowId, () => {
      this.send({ type: "close", toplevel: m.toplevel });
      return false;
    });
    useLinuxWindowsStore.getState().add({ toplevel: m.toplevel, windowId, ...s });
    this.linkDialogs();
    this.syncFocus();
    this.syncShown();
  }

  private updated(m: ToplevelMessage): void {
    const t = windowForToplevel(m.toplevel);
    if (!t) return;
    const s = shape(m);
    if (s.title !== t.title) useWindowStore.getState().updateTitle(t.windowId, s.title);
    useLinuxWindowsStore.getState().update(t.windowId, s);
    // The app took the parent back itself, so this is no dialog that outlived its window.
    if (s.parent === null && t.parent !== null && windowForToplevel(t.parent)) this.dialogs.delete(t.toplevel);
    this.linkDialogs();
  }

  /** Give the window manager every dialog's window, by the ids the host names them with. */
  private linkDialogs(): void {
    const all = Object.values(useLinuxWindowsStore.getState().byWindow);
    for (const t of all) if (t.parent !== null) this.dialogs.add(t.toplevel);
    useWindowStore.getState().linkDialogs(
      all.map((t) => ({
        id: t.windowId,
        parentId: t.parent === null ? undefined : windowForToplevel(t.parent)?.windowId,
        modal: t.modal,
      })),
    );
  }

  private destroyed(toplevel: number): void {
    const t = windowForToplevel(toplevel);
    if (!t) return;
    useLinuxWindowsStore.getState().remove(t.windowId);
    this.uncover(toplevel);
    this.painting.delete(toplevel);
    this.videos.drop(toplevel);
    streamStats.drop(toplevel);
    dropCanvas(toplevel);
    const windows = useWindowStore.getState();
    windows.unregisterCloseGuard(t.windowId);
    // A dialog leaves the app's next window no place, also when its own window went first, as in an app that quits.
    windows.closeWindow(t.windowId, { remember: !this.dialogs.delete(toplevel) });
  }

  /** The app of a window whose × was pressed doesn't answer the host, or does after all (ForceQuitDialog.tsx asks). */
  private responding(toplevel: number, responding: boolean): void {
    const t = windowForToplevel(toplevel);
    if (!t) return;
    const { askForceQuit, endForceQuit } = useLinuxWindowsStore.getState();
    if (responding) endForceQuit(t.pid, "hangs");
    else askForceQuit(t.windowId, "hangs");
  }

  private popup(m: PopupMessage): void {
    useLinuxWindowsStore.getState().setPopup({
      popup: m.popup,
      parent: m.parent,
      x: m.x,
      y: m.y,
      width: m.width,
      height: m.height,
      scale: m.scale || 1,
      geometry: m.geometry,
      grab: m.grab,
    });
  }

  private popupGone(popup: number): void {
    useLinuxWindowsStore.getState().removePopup(popup);
    this.painting.delete(popup);
    this.videos.drop(popup);
    dropCanvas(popup);
  }

  /**
   * The app asked the window manager for something. Maximize, restore,
   * minimize and full screen map to its own actions; a move or resize from
   * the app's own title bar or edge is started by the window body, which
   * knows where the pointer is. Attention
   * (an activation request, or an X11 urgency hint) marks the taskbar
   * button, which clears when the window is focused; only the owner raises
   * windows, so nothing is raised.
   */
  private request(toplevel: number, action: string, edges?: string): void {
    const t = windowForToplevel(toplevel);
    if (!t) return;
    const windows = useWindowStore.getState();
    const win = windows.windows.find((w) => w.id === t.windowId);
    if (!win) return;
    switch (action) {
      case "maximize":
        if (!win.isMaximized) windows.maximizeWindow(t.windowId);
        break;
      case "unmaximize":
        if (win.isMaximized) windows.restoreWindow(t.windowId);
        break;
      case "fullscreen":
      case "unfullscreen":
        windows.setFullScreen(t.windowId, action === "fullscreen");
        break;
      case "minimize":
        windows.hideWindow(t.windowId);
        break;
      case "attention":
        windows.requestAttention(t.windowId);
        break;
      case "move":
      case "resize":
        useLinuxWindowsStore.getState().setRequest({ windowId: t.windowId, action, edges });
        break;
    }
  }

  /** The tab lost the host, no one closed a window: each keeps its place in the tab, and its app remembers none. */
  private closeAllWindows(): void {
    this.fileDialogs.takeAllAway();
    this.keepAwake.set(false);
    const all = Object.values(useLinuxWindowsStore.getState().byWindow);
    const ids = new Set(all.map((t) => t.windowId));
    keepLinuxPlaces(useWindowStore.getState().windows.filter((w) => ids.has(w.id)));
    useLinuxWindowsStore.getState().clear();
    this.dialogs.clear();
    this.painting.clear();
    this.videos.dropAll();
    this.focused = null;
    this.startFromShown();
    dropAllCanvases();
    const windows = useWindowStore.getState();
    for (const t of all) {
      windows.unregisterCloseGuard(t.windowId);
      windows.closeWindow(t.windowId, { remember: false });
    }
  }
}
