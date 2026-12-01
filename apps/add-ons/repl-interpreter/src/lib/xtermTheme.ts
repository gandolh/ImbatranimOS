export type XtermTheme = {
  background: string;
  foreground: string;
  cursor: string;
  cursorAccent: string;
  selectionBackground: string;
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
  brightBlack: string;
  brightRed: string;
  brightGreen: string;
  brightYellow: string;
  brightBlue: string;
  brightMagenta: string;
  brightCyan: string;
  brightWhite: string;
};

export type VarResolver = (name: string) => string;

const ANSI_DARK = {
  black: "#3b3b40",
  red: "#ff6b6b",
  green: "#5fd75f",
  yellow: "#e5c07b",
  blue: "#61afef",
  magenta: "#c678dd",
  cyan: "#56b6c2",
  white: "#dcdcd6",
  brightBlack: "#5c5c63",
  brightRed: "#ff8787",
  brightGreen: "#87ff87",
  brightYellow: "#ffd787",
  brightBlue: "#87b9ff",
  brightMagenta: "#d7a3ff",
  brightCyan: "#7fd3dd",
  brightWhite: "#ffffff",
} as const;

const ANSI_LIGHT = {
  black: "#1c1c1f",
  red: "#b3261e",
  green: "#1a6e2e",
  yellow: "#8a6100",
  blue: "#1f5fd6",
  magenta: "#8e24aa",
  cyan: "#00697a",
  white: "#57575d",
  brightBlack: "#3f3f45",
  brightRed: "#d13b30",
  brightGreen: "#22843a",
  brightYellow: "#a37400",
  brightBlue: "#2f6fe0",
  brightMagenta: "#a334c0",
  brightCyan: "#0b7f92",
  brightWhite: "#16161a",
} as const;

const FALLBACK = { surface: "#0d0d0e", onSurface: "#f2f2ef", accent: "#c0263a" };

function firstNonEmpty(...values: string[]): string {
  for (const v of values) {
    const trimmed = v?.trim();
    if (trimmed) return trimmed;
  }
  return "";
}

export function buildXtermTheme(mode: "dark" | "light", resolve: VarResolver): XtermTheme {
  const ansi = mode === "light" ? ANSI_LIGHT : ANSI_DARK;
  const background = firstNonEmpty(resolve("--k-surface"), FALLBACK.surface);
  const foreground = firstNonEmpty(resolve("--k-on-surface"), FALLBACK.onSurface);
  const accent = firstNonEmpty(resolve("--accent"), FALLBACK.accent);
  return {
    background,
    foreground,
    cursor: accent,
    cursorAccent: background,
    selectionBackground: mode === "light" ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.18)",
    ...ansi,
  };
}

export function documentVarResolver(): VarResolver {
  const style = getComputedStyle(document.documentElement);
  return (name) => style.getPropertyValue(name);
}
