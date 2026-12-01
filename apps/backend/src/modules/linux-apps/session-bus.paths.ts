import { join } from "node:path";

export function sessionBusPath(runtimeDir: string, session: string): string {
  return join(runtimeDir, "imbatranim-bus", session);
}

export function sessionBusAddress(runtimeDir: string, session: string): string {
  return `unix:path=${sessionBusPath(runtimeDir, session)}`;
}
