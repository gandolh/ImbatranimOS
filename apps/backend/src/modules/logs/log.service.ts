import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { createReadStream, promises as fs } from "fs";
import * as os from "os";
import { join, resolve } from "path";
import { serialiseEntry, redact } from "./redact";

const LOG_DIR = join(".imbatranim", "logs");
const LOG_NAME = "system.log";
const ROTATED_NAME = "system.log.1";

const MAX_FILE_BYTES = () => Number(process.env.LOG_MAX_FILE_BYTES) || 2 * 1024 * 1024;

const MAX_READ_LIMIT = 2000;
const DEFAULT_READ_LIMIT = 200;

const CLIENT_ENTRY_BUDGET = () => Number(process.env.LOG_CLIENT_BUDGET) || 500;

export type LogLevel = "info" | "warn" | "error";
export type LogSource = "server" | "client";

export interface LogEntry {
  t: string;
  level: LogLevel;
  event: string;
  source: LogSource;
  msg: string;
  meta?: unknown;
}

export interface LogQuery {
  level?: LogLevel;
  q?: string;
  limit?: number;
}

@Injectable()
export class LogService implements OnModuleInit {
  private readonly logger = new Logger(LogService.name);

  private queue: Promise<void> = Promise.resolve();
  private currentBytes = 0;
  private ready = false;
  private clientEntries = 0;
  private warnedAboutWriteFailure = false;

  async onModuleInit(): Promise<void> {
    try {
      await fs.mkdir(this.dir(), { recursive: true });
      this.currentBytes = await this.sizeOf(this.path());
      this.ready = true;
    } catch (err) {
      this.logger.warn(`System log unavailable: ${String(err)}`);
    }
  }

  private dir(): string {
    return join(resolve(process.env.FILES_ROOT || os.homedir()), LOG_DIR);
  }
  private path(): string {
    return join(this.dir(), LOG_NAME);
  }
  private rotatedPath(): string {
    return join(this.dir(), ROTATED_NAME);
  }

  private async sizeOf(p: string): Promise<number> {
    try {
      return (await fs.stat(p)).size;
    } catch {
      return 0;
    }
  }

  record(level: LogLevel, event: string, msg: string, meta?: unknown, source: LogSource = "server"): void {
    const entry: LogEntry = {
      t: new Date().toISOString(),
      level,
      event,
      source,
      msg,
      ...(meta === undefined ? {} : { meta: redact(meta) }),
    };
    const line = serialiseEntry(entry as unknown as Record<string, unknown>);
    this.queue = this.queue.then(() => this.append(line)).catch(() => undefined);
  }

  audit(event: string, msg: string, meta?: unknown): void {
    this.record("info", event, msg, meta);
  }

  recordFromClient(event: string, msg: string, meta?: unknown): boolean {
    if (this.clientEntries >= CLIENT_ENTRY_BUDGET()) return false;
    this.clientEntries++;
    this.record("error", event, msg, meta, "client");
    return true;
  }

  private async append(line: string): Promise<void> {
    if (!this.ready) return;
    try {
      const bytes = Buffer.byteLength(line);
      if (this.currentBytes + bytes > MAX_FILE_BYTES()) await this.rotate();
      await fs.appendFile(this.path(), line, "utf8");
      this.currentBytes += bytes;
    } catch (err) {
      if (!this.warnedAboutWriteFailure) {
        this.warnedAboutWriteFailure = true;
        this.logger.warn(`System log write failed (further failures silent): ${String(err)}`);
      }
    }
  }

  private async rotate(): Promise<void> {
    try {
      await fs.rename(this.path(), this.rotatedPath());
    } catch {
      // Nothing to rotate (first write) — fine.
    }
    this.currentBytes = 0;
  }

  async tail(query: LogQuery = {}): Promise<{ entries: LogEntry[]; truncated: boolean }> {
    const limit = Math.min(Math.max(query.limit ?? DEFAULT_READ_LIMIT, 1), MAX_READ_LIMIT);
    const needle = query.q?.trim().toLowerCase() ?? "";
    const entries: LogEntry[] = [];

    for (const file of [this.path(), this.rotatedPath()]) {
      if (entries.length >= limit) break;
      const lines = await this.readLinesBackwards(file, limit - entries.length, (line) =>
        this.matches(line, query.level, needle),
      );
      entries.push(...lines);
    }
    return { entries, truncated: entries.length >= limit };
  }

  private matches(line: string, level: LogLevel | undefined, needle: string): boolean {
    if (level && !line.includes(`"level":"${level}"`)) return false;
    if (needle && !line.toLowerCase().includes(needle)) return false;
    return true;
  }

  private async readLinesBackwards(file: string, want: number, keep: (line: string) => boolean): Promise<LogEntry[]> {
    const size = await this.sizeOf(file);
    if (size === 0) return [];

    const CHUNK = 64 * 1024;
    const out: LogEntry[] = [];
    let end = size;
    let carry = "";

    while (end > 0 && out.length < want) {
      const start = Math.max(0, end - CHUNK);
      const chunk = await this.readRange(file, start, end - 1);
      const text = chunk + carry;
      const parts = text.split("\n");
      carry = start === 0 ? "" : (parts.shift() ?? "");
      for (let i = parts.length - 1; i >= 0 && out.length < want; i--) {
        const line = parts[i];
        if (line.length === 0 || !keep(line)) continue;
        const parsed = this.parse(line);
        if (parsed) out.push(parsed);
      }
      end = start;
    }
    if (carry.length > 0 && out.length < want && keep(carry)) {
      const parsed = this.parse(carry);
      if (parsed) out.push(parsed);
    }
    return out;
  }

  private readRange(file: string, start: number, end: number): Promise<string> {
    return new Promise((res, rej) => {
      const chunks: Buffer[] = [];
      createReadStream(file, { start, end })
        .on("data", (c: string | Buffer) => chunks.push(Buffer.from(c)))
        .on("end", () => res(Buffer.concat(chunks).toString("utf8")))
        .on("error", rej);
    });
  }

  private parse(line: string): LogEntry | null {
    try {
      const value = JSON.parse(line) as LogEntry;
      return typeof value?.event === "string" ? value : null;
    } catch {
      return null;
    }
  }

  async flush(): Promise<void> {
    await this.queue;
  }
}
