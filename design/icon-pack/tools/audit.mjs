// The contrast checks of DESIGN.md, in every look: tile on every surface, figure on tile, detail on figure.
// Run: node design/icon-pack/tools/audit.mjs   (exits 1 when a hard check fails)
import { HUES, LOOKS } from "./pack.mjs";
import { surfaces, wallpaper } from "./grounds.mjs";

const channel = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
export function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Hard floors (DESIGN.md, Checks). The wallpaper is reported, not gated: the desktop draws its own tile shadow there.
const FLOORS = { surface: 3, figure: 3, detail: 4.5 };

const worst = (tile, grounds) =>
  Object.entries(grounds).reduce((w, [name, hex]) => {
    const r = contrast(tile, hex);
    return !w || r < w.ratio ? { name, ratio: r } : w;
  }, null);

const say = (text) => process.stdout.write(`${text}\n`);
let failures = 0;
const f = (n) => n.toFixed(2);
for (const look of Object.keys(LOOKS)) {
  const t = LOOKS[look];
  const surf = surfaces(look);
  const wall = wallpaper(look);
  say(`\n${look}   (${Object.keys(surf).length} surfaces${Object.keys(wall).length ? `, ${Object.keys(wall).length} wallpaper areas` : ""})`);
  say("  hue       tile     surface (worst)                 paper/tile  screen/tile  deep/paper  pastel/screen  wallpaper");
  for (const h of HUES) {
    const c = t.hues[h];
    const s = worst(c.tile, surf);
    const w = Object.keys(wall).length ? worst(c.tile, wall) : null;
    const checks = [
      [s.ratio, FLOORS.surface],
      [contrast(t.paper, c.tile), FLOORS.figure],
      [contrast(t.screen, c.tile), FLOORS.figure],
      [contrast(c.deep, t.paper), FLOORS.detail],
      [contrast(c.pastel, t.screen), FLOORS.detail],
      [contrast(t.paper, t.screen), FLOORS.detail],
    ];
    const bad = checks.filter(([r, floor]) => r < floor).length;
    failures += bad;
    say(
      `  ${h.padEnd(9)} ${c.tile}  ${f(s.ratio)} ${`(${s.name})`.padEnd(27)}  ${f(checks[1][0]).padStart(10)}  ${f(checks[2][0]).padStart(11)}  ${f(checks[3][0]).padStart(10)}  ${f(checks[4][0]).padStart(13)}  ${w ? `${f(w.ratio)} (${w.name})` : "-"}${bad ? "   FAIL" : ""}`,
    );
  }
}
say(failures ? `\n${failures} check(s) under the floor.` : "\nEvery hard check passes.");
process.exit(failures ? 1 : 0);
