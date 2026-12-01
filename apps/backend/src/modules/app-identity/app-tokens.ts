import { Injectable } from "@nestjs/common";

import type { AppIdentity } from "./app-identity.types";

export const APP_TOKEN_IDLE_MS = 6 * 60 * 60_000;
export const MAX_APP_TOKENS = 1024;

export const APP_TOKEN_SHAPE = /^[0-9a-f]{64}$/;

interface Entry {
  readonly identity: AppIdentity;
  readonly sid: string;
  lastUsed: number;
}

export type RegisterResult = "registered" | "taken";

@Injectable()
export class AppTokens {
  private readonly entries = new Map<string, Entry>();

  register(token: string, sid: string, identity: AppIdentity, now = Date.now()): RegisterResult {
    if (!APP_TOKEN_SHAPE.test(token)) {
      throw new Error("An app token is 64 lowercase hex characters");
    }
    if (this.entries.has(token)) return "taken";
    this.sweep(now);
    this.revokeInstance(sid, identity.instanceId);
    while (this.entries.size >= MAX_APP_TOKENS) {
      const oldest = this.entries.keys().next().value as string;
      this.entries.delete(oldest);
    }
    this.entries.set(token, {
      identity: Object.freeze({
        ...identity,
        groups: Object.freeze([...identity.groups]),
      }),
      sid,
      lastUsed: now,
    });
    return "registered";
  }

  resolve(token: string, sid: string, now = Date.now()): AppIdentity | null {
    if (!APP_TOKEN_SHAPE.test(token)) return null;
    const entry = this.entries.get(token);
    if (!entry) return null;
    if (now - entry.lastUsed > APP_TOKEN_IDLE_MS) {
      this.entries.delete(token);
      return null;
    }
    if (entry.sid !== sid) return null;
    this.entries.delete(token);
    entry.lastUsed = now;
    this.entries.set(token, entry);
    return entry.identity;
  }

  revoke(token: string): void {
    this.entries.delete(token);
  }

  revokeInstance(sid: string, instanceId: string): void {
    for (const [token, entry] of this.entries) {
      if (entry.sid === sid && entry.identity.instanceId === instanceId) {
        this.entries.delete(token);
      }
    }
  }

  revokeApp(appId: string): void {
    for (const [token, entry] of this.entries) {
      if (entry.identity.appId === appId) this.entries.delete(token);
    }
  }

  instances(sid: string, now = Date.now()): AppIdentity[] {
    const live: AppIdentity[] = [];
    for (const entry of this.entries.values()) {
      if (entry.sid === sid && now - entry.lastUsed <= APP_TOKEN_IDLE_MS) {
        live.push(entry.identity);
      }
    }
    return live;
  }

  get size(): number {
    return this.entries.size;
  }

  private sweep(now: number): void {
    for (const [token, entry] of this.entries) {
      if (now - entry.lastUsed > APP_TOKEN_IDLE_MS) this.entries.delete(token);
    }
  }
}
