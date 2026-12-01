import {
  BACKPRESSURE_HIGH_WATER,
  BACKPRESSURE_LOW_WATER,
  BACKPRESSURE_POLL_MS,
  DETACH_MS,
  RING_BYTES,
  MAX_COLS,
  MAX_ROWS,
} from "./pty.constants";

export interface Disposable {
  dispose(): void;
}

export interface PtyLike {
  onData(cb: (data: string) => void): Disposable;
  onExit(cb: (e: { exitCode: number; signal?: number }) => void): Disposable;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(signal?: string): void;
  pause(): void;
  resume(): void;
}

export interface SocketLike {
  readonly bufferedAmount: number;
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: string, cb: (...args: unknown[]) => void): void;
  ping?(): void;
  terminate?(): void;
}

const WS_OPEN = 1;

type TimerHandle = ReturnType<typeof setInterval>;
type TimeoutHandle = ReturnType<typeof setTimeout>;

type ClientMessage =
  { type: "input"; data: string } | { type: "resize"; cols: number; rows: number } | { type: "close" };

const RESET = "\x1bc";

export interface PtySessionOptions {
  highWater?: number;
  lowWater?: number;
  pollMs?: number;
  setIntervalFn?: (fn: () => void, ms: number) => TimerHandle;
  clearIntervalFn?: (handle: TimerHandle) => void;
  detachMs?: number;
  ringBytes?: number;
  setTimeoutFn?: (fn: () => void, ms: number) => TimeoutHandle;
  clearTimeoutFn?: (handle: TimeoutHandle) => void;
  onDispose?: () => void;
}

export class PtySession {
  private readonly highWater: number;
  private readonly lowWater: number;
  private readonly pollMs: number;
  private readonly setIntervalFn: (fn: () => void, ms: number) => TimerHandle;
  private readonly clearIntervalFn: (handle: TimerHandle) => void;

  private readonly detachMs: number;
  private readonly ringBytes: number;
  private readonly setTimeoutFn: (fn: () => void, ms: number) => TimeoutHandle;
  private readonly clearTimeoutFn: (handle: TimeoutHandle) => void;
  private readonly onDispose: (() => void) | undefined;

  private readonly disposables: Disposable[] = [];
  private drainTimer: TimerHandle | null = null;
  private paused = false;
  private disposed = false;
  private socket: SocketLike | null = null;
  private closeMeant = false;
  private detachTimer: TimeoutHandle | null = null;
  private ring: string[] = [];
  private ringSize = 0;
  private settleProbe: ((held: boolean) => void) | null = null;

  constructor(
    private readonly pty: PtyLike,
    socket: SocketLike,
    opts: PtySessionOptions = {},
  ) {
    this.highWater = opts.highWater ?? BACKPRESSURE_HIGH_WATER;
    this.lowWater = opts.lowWater ?? BACKPRESSURE_LOW_WATER;
    this.pollMs = opts.pollMs ?? BACKPRESSURE_POLL_MS;
    this.setIntervalFn = opts.setIntervalFn ?? ((fn, ms) => setInterval(fn, ms));
    this.clearIntervalFn = opts.clearIntervalFn ?? ((h) => clearInterval(h));
    this.detachMs = opts.detachMs ?? DETACH_MS;
    this.ringBytes = opts.ringBytes ?? RING_BYTES;
    this.setTimeoutFn = opts.setTimeoutFn ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimeoutFn = opts.clearTimeoutFn ?? ((h) => clearTimeout(h));
    this.onDispose = opts.onDispose;

    this.disposables.push(this.pty.onData((d) => this.onPtyData(d)));
    this.disposables.push(this.pty.onExit((e) => this.onPtyExit(e)));

    this.bind(socket);
  }

  attach(socket: SocketLike): boolean {
    if (this.disposed || this.socket !== null) return false;
    if (this.detachTimer !== null) {
      this.clearTimeoutFn(this.detachTimer);
      this.detachTimer = null;
    }
    this.bind(socket);
    this.safeSend(RESET + this.ring.join(""));
    return true;
  }

  get attached(): boolean {
    return !this.disposed && this.socket !== null;
  }

  probe(ms: number): Promise<boolean> {
    const socket = this.socket;
    if (this.disposed || socket === null) return Promise.resolve(false);
    if (!socket.ping) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = this.setTimeoutFn(() => {
        try {
          socket.terminate?.();
        } catch {
          /* noop */
        }
        if (this.socket === socket) this.onSocketGone();
        settle(false);
      }, ms);
      const settle = (held: boolean): void => {
        if (this.settleProbe !== settle) return;
        this.settleProbe = null;
        this.clearTimeoutFn(timer);
        resolve(held && this.attached);
      };
      this.settleProbe = settle;
      try {
        socket.ping?.();
      } catch {
        /* the timer answers */
      }
    });
  }

  resize(cols: number, rows: number): void {
    const c = Math.min(MAX_COLS, Math.max(1, Math.floor(cols)));
    const r = Math.min(MAX_ROWS, Math.max(1, Math.floor(rows)));
    try {
      this.pty.resize(c, r);
    } catch {
      /* ignore resize on a dead pty */
    }
  }

  private bind(socket: SocketLike): void {
    this.socket = socket;
    this.closeMeant = false;
    socket.on("message", (raw: unknown) => {
      if (this.socket === socket) this.onClientMessage(raw);
    });
    socket.on("close", () => {
      if (this.socket === socket) this.onSocketGone();
    });
    socket.on("error", () => {
      if (this.socket === socket) this.onSocketGone();
    });
    socket.on("pong", () => {
      if (this.socket === socket) this.settleProbe?.(true);
    });
  }

  private onSocketGone(): void {
    if (this.disposed) return;
    if (this.closeMeant || this.detachMs <= 0) {
      this.dispose();
      return;
    }
    this.socket = null;
    this.settleProbe?.(false);
    this.clearDrainTimer();
    if (this.paused) {
      this.paused = false;
      try {
        this.pty.resume();
      } catch {
        /* pty may have exited */
      }
    }
    this.detachTimer = this.setTimeoutFn(() => this.dispose(1000, "detached-timeout"), this.detachMs);
  }

  private onPtyData(data: string): void {
    if (this.disposed) return;
    this.keep(data);
    if (this.socket === null) return;
    this.safeSend(data);
    this.applyBackpressure();
  }

  private keep(data: string): void {
    this.ring.push(data);
    this.ringSize += data.length;
    while (this.ringSize > this.ringBytes && this.ring.length > 0) {
      const over = this.ringSize - this.ringBytes;
      const first = this.ring[0] ?? "";
      if (first.length <= over) {
        this.ring.shift();
        this.ringSize -= first.length;
      } else {
        const line = first.indexOf("\n", over);
        const cut = line === -1 ? over : line + 1;
        this.ring[0] = first.slice(cut);
        this.ringSize -= cut;
      }
    }
  }

  private onPtyExit(e: { exitCode: number; signal?: number }): void {
    if (this.disposed) return;
    this.safeSend(`\r\n[process exited (code ${e.exitCode})]\r\n`);
    this.dispose(1000, "pty-exit");
  }

  private applyBackpressure(): void {
    if (this.paused || this.disposed || this.socket === null) return;
    if (this.socket.bufferedAmount < this.highWater) return;
    this.paused = true;
    try {
      this.pty.pause();
    } catch {
      /* pty may have exited */
    }
    this.drainTimer = this.setIntervalFn(() => this.checkDrain(), this.pollMs);
  }

  private checkDrain(): void {
    if (this.disposed || this.socket === null) return;
    if (this.socket.bufferedAmount > this.lowWater) return;
    this.clearDrainTimer();
    this.paused = false;
    try {
      this.pty.resume();
    } catch {
      /* pty may have exited */
    }
  }

  private onClientMessage(raw: unknown): void {
    if (this.disposed) return;
    const msg = this.parseMessage(raw);
    if (!msg) return;
    if (msg.type === "input") {
      try {
        this.pty.write(msg.data);
      } catch {
        /* pty may have exited; onExit will tear down */
      }
    } else if (msg.type === "close") {
      this.closeMeant = true;
    } else {
      this.resize(msg.cols, msg.rows);
    }
  }

  private parseMessage(raw: unknown): ClientMessage | null {
    let text: string;
    if (typeof raw === "string") text = raw;
    else if (raw instanceof Buffer) text = raw.toString("utf8");
    else if (raw && typeof (raw as { toString?: unknown }).toString === "function") {
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      text = String(raw);
    } else return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return null;
    }
    if (!parsed || typeof parsed !== "object") return null;
    const msg = parsed as Record<string, unknown>;

    if (msg.type === "input" && typeof msg.data === "string") {
      return { type: "input", data: msg.data };
    }
    if (msg.type === "close") return { type: "close" };
    if (msg.type === "resize" && Number.isFinite(msg.cols) && Number.isFinite(msg.rows)) {
      return {
        type: "resize",
        cols: msg.cols as number,
        rows: msg.rows as number,
      };
    }
    return null;
  }

  dispose(code = 1000, reason = "closed"): void {
    if (this.disposed) return;
    this.disposed = true;

    this.clearDrainTimer();
    this.settleProbe?.(false);
    if (this.detachTimer !== null) {
      this.clearTimeoutFn(this.detachTimer);
      this.detachTimer = null;
    }
    this.ring = [];
    this.ringSize = 0;
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        /* noop */
      }
    }
    try {
      this.pty.kill();
    } catch {
      /* already dead */
    }
    try {
      if (this.socket?.readyState === WS_OPEN) this.socket.close(code, reason);
    } catch {
      /* noop */
    }
    this.onDispose?.();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  private safeSend(data: string): void {
    if (this.socket?.readyState !== WS_OPEN) return;
    try {
      this.socket.send(data);
    } catch {
      /* socket went away between the readyState check and send */
    }
  }

  private clearDrainTimer(): void {
    if (this.drainTimer !== null) {
      this.clearIntervalFn(this.drainTimer);
      this.drainTimer = null;
    }
  }
}
