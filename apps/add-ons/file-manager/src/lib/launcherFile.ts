const MAIN_GROUP = "[Desktop Entry]";
const APP_KEY = "X-Imbatranim-App";

export function isLauncherFile(name: string): boolean {
  return name.toLowerCase().endsWith(".desktop");
}

/** The desktop entry spec keeps `X-` keys for vendors; Files reads this one and never `Exec=`. */
export function launcherApp(text: string): string | null {
  let inMain = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("[") && line.endsWith("]")) {
      inMain = line === MAIN_GROUP;
      continue;
    }
    if (!inMain || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq > 0 && line.slice(0, eq).trim() === APP_KEY) {
      const value = line.slice(eq + 1).trim();
      return value === "" ? null : value;
    }
  }
  return null;
}
