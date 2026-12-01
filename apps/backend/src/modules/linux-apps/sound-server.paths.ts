import { join } from "node:path";

export function soundServerPath(runtimeDir: string, session: string): string {
  return join(runtimeDir, "imbatranim-sound", session);
}

export function soundServerEnv(runtimeDir: string, session: string): { PULSE_SERVER: string; PULSE_COOKIE: string } {
  return {
    PULSE_SERVER: `unix:${soundServerPath(runtimeDir, session)}`,
    PULSE_COOKIE: join(runtimeDir, "imbatranim-sound", "cookie"),
  };
}
