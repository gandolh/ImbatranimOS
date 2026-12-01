import { homedir, userInfo } from "os";
import { constants as fsConstants } from "fs";
import { access, stat } from "fs/promises";
import { isAbsolute } from "path";
import { isValidSessionId } from "../wayland/wayland.protocol";
import { sessionBusAddress } from "../linux-apps/session-bus.paths";
import { soundServerEnv } from "../linux-apps/sound-server.paths";

export const PTY_PATH = "/api/pty";

export const DEFAULT_COLS = 80;
export const DEFAULT_ROWS = 24;

export const MAX_COLS = 1000;
export const MAX_ROWS = 1000;

export const MAX_SESSIONS = 12;

export const BACKPRESSURE_HIGH_WATER = 1024 * 1024;
export const BACKPRESSURE_LOW_WATER = 256 * 1024;
export const BACKPRESSURE_POLL_MS = 50;

export const DETACH_MS = 30_000;

export const RING_BYTES = 256 * 1024;

export const TERM_PROGRAM = "imbatranim";

export const CLOSE_SHELL_ATTACHED = 4409;

export const RESUME_PROBE_MS = 2_000;

export function isShellToken(value: string | null): value is string {
  return value !== null && /^[A-Za-z0-9_-]{8,64}$/.test(value);
}

export function resolveShell(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = env.SHELL?.trim();
  if (fromEnv) return fromEnv;
  try {
    const info = userInfo();
    if (info.shell && info.shell.trim()) return info.shell;
  } catch {
    /* userInfo can throw on some platforms; fall through */
  }
  return "/bin/sh";
}

export function resolveHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.HOME?.trim() || homedir() || process.cwd();
}

export async function startDirectory(requested: string | null | undefined, home: string): Promise<string> {
  // eslint-disable-next-line no-control-regex -- control characters are what is refused
  if (!requested || !isAbsolute(requested) || /[\u0000-\u001f\u007f]/.test(requested)) return home;
  try {
    if (!(await stat(requested)).isDirectory()) return home;
    await access(requested, fsConstants.X_OK);
    return requested;
  } catch {
    return home;
  }
}

export function terminalEnv(
  base: NodeJS.ProcessEnv,
  desktopSession?: string | null,
  x11Display?: number | null,
  version?: string,
): NodeJS.ProcessEnv {
  const env = { ...base };
  env.TERM_PROGRAM = TERM_PROGRAM;
  if (version && version !== "unknown") env.TERM_PROGRAM_VERSION = version;
  else delete env.TERM_PROGRAM_VERSION;
  const runtimeDir = env.XDG_RUNTIME_DIR?.trim();
  delete env.DISPLAY;
  if (desktopSession && isValidSessionId(desktopSession)) {
    env.WAYLAND_DISPLAY = `wayland-${desktopSession}`;
    if (typeof x11Display === "number" && Number.isInteger(x11Display) && x11Display >= 0) {
      env.DISPLAY = `:${x11Display}`;
    }
    if (runtimeDir) {
      env.DBUS_SESSION_BUS_ADDRESS = sessionBusAddress(runtimeDir, desktopSession);
      Object.assign(env, soundServerEnv(runtimeDir, desktopSession));
    }
  } else {
    delete env.WAYLAND_DISPLAY;
    delete env.DBUS_SESSION_BUS_ADDRESS;
    delete env.PULSE_SERVER;
    delete env.PULSE_COOKIE;
  }
  const stateHome = env.NIX_STATE_HOME?.trim();
  if (stateHome) {
    const profileBin = `${stateHome}/profile/bin`;
    const parts = (env.PATH ?? "").split(":").filter((p) => p !== "");
    if (!parts.includes(profileBin)) {
      env.PATH = [profileBin, ...parts].join(":");
    }
  }
  return env;
}
