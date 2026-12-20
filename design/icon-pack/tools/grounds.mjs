// The grounds an icon sits on, read from the OS's own token blocks so the sheet and the audit can't drift from them.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CSS = readFileSync(fileURLToPath(new URL("../../../apps/core/src/index.css", import.meta.url)), "utf8");

/** Every `--k-*` colour of one look ("apricot-light"), as a map from the name without `--k-` to its hex. */
export function lookColours(look) {
  const [theme, mode] = look.split("-");
  const block = CSS.match(new RegExp(`\\[data-os-theme="${theme}"\\]\\[data-theme="${mode}"\\]\\s*\\{([\\s\\S]*?)\\n\\}`));
  if (!block) throw new Error(`no token block for ${look}`);
  const out = {};
  for (const [, name, hex] of block[1].matchAll(/--k-([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)) out[name] = hex.toLowerCase();
  return out;
}

/** The surfaces icons sit on without a host shadow: Start, the taskbar, title bars, Settings' lists, menus. */
export function surfaces(look) {
  const c = lookColours(look);
  return Object.fromEntries(Object.entries(c).filter(([k]) => /^surface(-dim|-bright|-container(-\w+)?)?$/.test(k)));
}

/** The default wallpaper's large areas (the sky bands and the hills; the sun and clouds are small). Apricot only. */
export function wallpaper(look) {
  const c = lookColours(look);
  return Object.fromEntries(Object.entries(c).filter(([k]) => /^wall-(sky|hill)-\d$/.test(k)));
}
