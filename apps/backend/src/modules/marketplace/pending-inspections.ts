import { HttpException, HttpStatus, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import { basename } from "path";

import type { Descriptor } from "./catalog";
import type { AppSource } from "./source-url";

export const PENDING_TTL_MS = 15 * 60_000;
export const MAX_PENDING = 4;
const SWEEP_MS = 60_000;

export interface PendingInspection {
  id: string;
  buildId: string;
  dir: string;
  root: string;
  native: { descriptor: Descriptor; manifest: unknown };
  source: AppSource;
  expiresAt: number;
}

@Injectable()
export class PendingInspections implements OnModuleInit, OnModuleDestroy {
  private readonly entries = new Map<string, PendingInspection>();
  private running = 0;
  private readonly cloning = new Set<string>();
  private sweepTimer: NodeJS.Timeout | null = null;

  onModuleInit(): void {
    this.sweepTimer = setInterval(() => void this.sweep(), SWEEP_MS);
    this.sweepTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
    for (const pending of [...this.entries.keys()]) await this.cancel(pending);
  }

  reserve(now = Date.now()): () => void {
    void this.sweep(now);
    if (this.entries.size + this.running >= MAX_PENDING) {
      throw new HttpException(
        `${MAX_PENDING} checked apps are already waiting for Install or Cancel. Answer one of them first.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.running += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.running -= 1;
    };
  }

  startCloning(dir: string): void {
    this.cloning.add(basename(dir));
  }

  stopCloning(dir: string): void {
    this.cloning.delete(basename(dir));
  }

  add(entry: Omit<PendingInspection, "expiresAt">, now = Date.now()): string {
    const pending = randomBytes(16).toString("hex");
    this.entries.set(pending, { ...entry, expiresAt: now + PENDING_TTL_MS });
    return pending;
  }

  get(pending: string, now = Date.now()): PendingInspection | null {
    const entry = this.entries.get(pending);
    if (!entry) return null;
    if (entry.expiresAt <= now) {
      void this.cancel(pending);
      return null;
    }
    return entry;
  }

  take(pending: string): void {
    this.entries.delete(pending);
  }

  async cancel(pending: string): Promise<void> {
    const entry = this.entries.get(pending);
    if (!entry) return;
    this.entries.delete(pending);
    await fs.rm(entry.dir, { recursive: true, force: true });
  }

  holds(name: string): boolean {
    if (this.cloning.has(name)) return true;
    for (const entry of this.entries.values()) {
      if (basename(entry.dir) === name) return true;
    }
    return false;
  }

  async sweep(now = Date.now()): Promise<void> {
    const expired: string[] = [];
    for (const [pending, entry] of this.entries) {
      if (entry.expiresAt > now) continue;
      this.entries.delete(pending);
      expired.push(entry.dir);
    }
    for (const dir of expired) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }

  get size(): number {
    return this.entries.size;
  }
}
