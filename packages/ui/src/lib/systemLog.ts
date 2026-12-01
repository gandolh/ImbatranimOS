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
