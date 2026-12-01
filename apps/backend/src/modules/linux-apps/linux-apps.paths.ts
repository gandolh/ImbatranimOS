import { dirname, join } from "path";

export interface LinuxAppsPaths {
  indexDir: string;
  pinFile: string;
  profile: string;
  cacheDir: string;
  store: string;
  xwaylandProfile: string;
}

export function linuxAppsPaths(env: NodeJS.ProcessEnv = process.env): LinuxAppsPaths | null {
  const state = env.NIX_STATE_HOME?.trim();
  if (!state) return null;
  return {
    indexDir: env.LINUX_APPS_INDEX_DIR?.trim() || "/usr/share/imbatranim/nix",
    pinFile: env.LINUX_APPS_PIN_FILE?.trim() || "/etc/nix/nixpkgs-pin.env",
    profile: join(state, "profile"),
    cacheDir: join(dirname(state), "linux-apps"),
    store: env.LINUX_APPS_STORE?.trim() || "/nix/store",
    xwaylandProfile: join(state, "profiles", "imbatranim-xwayland"),
  };
}

export function pinStateFile(paths: LinuxAppsPaths): string {
  return join(paths.cacheDir, "pins.json");
}

export function pinIndexDir(paths: LinuxAppsPaths, commit: string): string {
  return join(paths.cacheDir, "pins", commit);
}

export function xwaylandBinary(paths: LinuxAppsPaths): string {
  return join(paths.xwaylandProfile, "bin", "Xwayland");
}

export function parsePin(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}
