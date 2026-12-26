import { Injectable, PayloadTooLargeException } from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import * as fs from "fs/promises";
import { join } from "path";

import { DbService } from "../../db/db.service";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { draftsDir } from "./drafts.paths";

/** The most text one draft holds, in UTF-8 bytes. */
export const MAX_DRAFT_BYTES = 1024 * 1024;
/** A draft nobody wrote for this long is gone. */
export const DRAFT_TTL_MS = 30 * 24 * 60 * 60_000;
const SWEEP_EVERY_MS = 60 * 60_000;

/** What a draft is of: a file, or a text that has none yet, by the id its window made. */
export type DraftOf = { root: string; path: string } | { id: string };

export interface DraftText {
  text: string;
  /** The version of the file the text builds on, or null. */
  version: string | null;
  /** What the app calls a text that has no file yet, or null. */
  name: string | null;
}

export interface Draft extends DraftText {
  savedAt: string;
}

/** `holder` is the running copy of the app that has the text open. */
type Stored = DraftText & { holder: string };

/**
 * Unsaved text, one file on the disk per app and document. The name says the app and whether the text has a file of
 * its own, and hides the document's path; the modification time is when the text was last written.
 *
 * An app reaches its own drafts only, whatever window or session it runs in. Calls take turns, so a save that is
 * under way never writes over a later drop.
 */
@Injectable()
export class DraftsService {
  private turn: Promise<unknown> = Promise.resolve();
  private sweptAt: number | null = null;

  constructor(private readonly db: DbService) {}

  async save(app: AppIdentity, of: DraftOf, draft: DraftText): Promise<void> {
    if (Buffer.byteLength(draft.text) > MAX_DRAFT_BYTES) {
      throw new PayloadTooLargeException(`A draft holds at most ${MAX_DRAFT_BYTES} bytes`);
    }
    await this.inTurn(() => this.write(nameOf(app, of), { ...draft, holder: app.instanceId }, Date.now()));
  }

  /**
   * The draft of a document, or null. The copy that asks has the text open from now on.
   *
   * With `open`, the copies that are still there, a new text that has no draft under its id takes over the newest one
   * that a copy which is gone left behind.
   */
  load(app: AppIdentity, of: DraftOf, open?: readonly string[]): Promise<Draft | null> {
    return this.inTurn(async () => {
      const name = nameOf(app, of);
      const own = await this.read(name);
      if (own) return "id" in of ? this.hand(app, name, name, own) : answer(own);
      if (!("id" in of) || open === undefined) return null;
      const left = await this.newestLeft(app, open);
      return left && this.hand(app, left.name, name, left);
    });
  }

  drop(app: AppIdentity, of: DraftOf): Promise<void> {
    return this.inTurn(() => fs.rm(join(this.dir(), nameOf(app, of)), { force: true }));
  }

  private dir(): string {
    return draftsDir(this.db.path());
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const run = this.turn.then(async () => {
      await this.sweep();
      return work();
    });
    this.turn = run.catch(() => undefined);
    return run;
  }

  /** Puts a text under `to`, open in the copy that asked. Its age stays. */
  private async hand(app: AppIdentity, from: string, to: string, found: Found): Promise<Draft> {
    if (from !== to || found.stored.holder !== app.instanceId) {
      await this.write(to, { ...found.stored, holder: app.instanceId }, found.savedAt);
      if (from !== to) await fs.rm(join(this.dir(), from), { force: true });
    }
    return answer(found);
  }

  private async newestLeft(app: AppIdentity, open: readonly string[]): Promise<(Found & { name: string }) | null> {
    let newest: (Found & { name: string }) | null = null;
    for (const name of await this.names()) {
      if (!name.startsWith(`${app.appId}.new.`)) continue;
      const found = await this.read(name);
      if (!found || open.includes(found.stored.holder)) continue;
      if (!newest || found.savedAt > newest.savedAt) newest = { ...found, name };
    }
    return newest;
  }

  private async names(): Promise<string[]> {
    return fs.readdir(this.dir()).catch(() => []);
  }

  private async read(name: string): Promise<Found | null> {
    const abs = join(this.dir(), name);
    try {
      const { mtimeMs } = await fs.stat(abs);
      if (isOld(mtimeMs)) return null;
      const stored = storedFrom(JSON.parse(await fs.readFile(abs, "utf8")));
      return stored && { stored, savedAt: mtimeMs };
    } catch {
      return null;
    }
  }

  private async write(name: string, stored: Stored, savedAt: number): Promise<void> {
    const dir = this.dir();
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const part = join(dir, `${randomUUID()}.part`);
    try {
      await fs.writeFile(part, JSON.stringify(stored), { mode: 0o600 });
      await fs.utimes(part, savedAt / 1000, savedAt / 1000);
      await fs.rename(part, join(dir, name));
    } catch (err) {
      await fs.rm(part, { force: true });
      throw err;
    }
  }

  /** Deletes the old ones, with the first call after a start and once an hour from then on. */
  private async sweep(): Promise<void> {
    const now = Date.now();
    if (this.sweptAt !== null && Math.abs(now - this.sweptAt) < SWEEP_EVERY_MS) return;
    this.sweptAt = now;
    for (const name of await this.names()) {
      const abs = join(this.dir(), name);
      const stat = await fs.stat(abs).catch(() => null);
      if (stat && isOld(stat.mtimeMs)) await fs.rm(abs, { force: true });
    }
  }
}

type Found = { stored: Stored; savedAt: number };

function answer({ stored, savedAt }: Found): Draft {
  const { text, version, name } = stored;
  return { text, version, name, savedAt: new Date(savedAt).toISOString() };
}

function isOld(savedAt: number): boolean {
  return Date.now() - savedAt > DRAFT_TTL_MS;
}

function nameOf(app: AppIdentity, of: DraftOf): string {
  const [kind, what] = "id" in of ? ["new", of.id] : ["file", `${of.root}:${of.path}`];
  return `${app.appId}.${kind}.${createHash("sha256").update(what).digest("hex")}.json`;
}

function storedFrom(value: unknown): Stored | null {
  if (typeof value !== "object" || value === null) return null;
  const { text, version, name, holder } = value as Record<string, unknown>;
  if (typeof text !== "string" || typeof holder !== "string") return null;
  return {
    text,
    holder,
    version: typeof version === "string" ? version : null,
    name: typeof name === "string" ? name : null,
  };
}
