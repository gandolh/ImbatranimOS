import { desktopSessionId } from "@imbatranim/ui";

export type StartFolder = { cwd: string } | { root: string; path: string };

export function startFolderFrom(payload: unknown): StartFolder | null {
  if (typeof payload !== "object" || payload === null) return null;
  const p = payload as { cwd?: unknown; root?: unknown; path?: unknown };
  if (typeof p.cwd === "string" && p.cwd.startsWith("/")) return { cwd: p.cwd };
  if (typeof p.root === "string" && p.root !== "")
    return { root: p.root, path: typeof p.path === "string" ? p.path : "" };
  return null;
}

export function buildPtyUrl(
  cols: number,
  rows: number,
  shell?: { token: string; resume: boolean },
  start?: StartFolder | null,
): string {
  const named = shell ? `&${shell.resume ? "resume" : "shell"}=${encodeURIComponent(shell.token)}` : "";
  const folder = !start
    ? ""
    : "cwd" in start
      ? `&cwd=${encodeURIComponent(start.cwd)}`
      : `&root=${encodeURIComponent(start.root)}&path=${encodeURIComponent(start.path)}`;
  const query = `?cols=${cols}&rows=${rows}&session=${encodeURIComponent(desktopSessionId())}${named}${folder}`;
  const base = import.meta.env.VITE_API_URL as string | undefined;

  if (base) {
    const u = new URL(base, window.location.href);
    const scheme = u.protocol === "https:" ? "wss:" : "ws:";
    const path = u.pathname.replace(/\/+$/, "");
    return `${scheme}//${u.host}${path}/pty${query}`;
  }

  const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${window.location.host}/api/pty${query}`;
}
