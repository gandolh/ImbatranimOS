import { Logger } from "@nestjs/common";
import { Socket } from "net";

import { resolvePublicTarget } from "./egress";

const CONNECT_TIMEOUT_MS = 10_000;

const HIGH_WATER = 128;

const logger = new Logger("BrowserRelay");

export class GuardedTcpSocket {
  private socket: Socket | null = null;
  private readonly queue: Buffer[] = [];
  private waiter: ((chunk: Buffer | null) => void) | null = null;
  private ended = false;
  private paused = false;

  constructor(
    readonly hostname: string,
    readonly port: number,
  ) {}

  async connect(): Promise<void> {
    let target: Awaited<ReturnType<typeof resolvePublicTarget>>;
    try {
      target = await resolvePublicTarget(this.hostname, this.port);
    } catch (err) {
      logger.warn(`Refused a stream to ${this.hostname}:${this.port}: ${(err as Error).message}`);
      throw err;
    }
    await new Promise<void>((resolve, reject) => {
      const socket = new Socket();
      this.socket = socket;
      socket.setNoDelay(true);
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error("connect timed out"));
      }, CONNECT_TIMEOUT_MS);
      socket.once("connect", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.on("data", (chunk: Buffer) => this.push(chunk));
      socket.on("error", () => undefined);
      socket.on("close", () => {
        clearTimeout(timer);
        this.finish();
        reject(new Error("closed before connecting"));
      });
      socket.connect({
        host: target.address,
        port: this.port,
        family: target.family,
      });
    });
  }

  private push(chunk: Buffer): void {
    if (this.waiter) {
      const wake = this.waiter;
      this.waiter = null;
      wake(chunk);
      return;
    }
    this.queue.push(chunk);
    if (this.queue.length >= HIGH_WATER && this.socket && !this.paused) {
      this.socket.pause();
      this.paused = true;
    }
  }

  private finish(): void {
    this.ended = true;
    this.socket = null;
    if (this.waiter) {
      const wake = this.waiter;
      this.waiter = null;
      wake(null);
    }
  }

  recv(): Promise<Buffer | null> {
    const next = this.queue.shift();
    if (next) {
      if (this.paused && this.queue.length < HIGH_WATER / 2) this.resume();
      return Promise.resolve(next);
    }
    if (this.ended) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.waiter = resolve;
    });
  }

  send(data: Uint8Array): Promise<void> {
    const socket = this.socket;
    if (!socket) return Promise.resolve();
    return new Promise((resolve) => {
      socket.write(data, () => resolve());
    });
  }

  close(): Promise<void> {
    this.socket?.destroy();
    this.finish();
    return Promise.resolve();
  }

  pause(): void {
    if (this.socket && this.queue.length >= HIGH_WATER) {
      this.socket.pause();
      this.paused = true;
    }
  }

  resume(): void {
    if (this.socket && this.paused) {
      this.socket.resume();
      this.paused = false;
    }
  }
}

export class RefusedUdpSocket {
  constructor(
    readonly hostname: string,
    readonly port: number,
  ) {}
  connect(): Promise<void> {
    return Promise.reject(new Error("UDP streams are not allowed"));
  }
  recv(): Promise<null> {
    return Promise.resolve(null);
  }
  send(): Promise<void> {
    return Promise.resolve();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
  pause(): void {}
  resume(): void {}
}
