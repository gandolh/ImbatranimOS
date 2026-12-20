// Draws the pack's sheets from pack.mjs on the OS's real grounds and writes them to design/icon-pack/sheets/.
// Run from the repo root: node design/icon-pack/tools/sheet.mjs [tag] [--chromium=<path to a Chromium binary>]
// Uses the repo's Playwright and its browser unless --chromium names another build.
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { ICONS, LOOKS, svg, tokenCss } from "./pack.mjs";
import { lookColours } from "./grounds.mjs";

const args = process.argv.slice(2);
const tag = args.find((a) => !a.startsWith("--")) ?? "v2";
const executablePath = args.find((a) => a.startsWith("--chromium="))?.slice("--chromium=".length);
const OUT = fileURLToPath(new URL("../sheets/", import.meta.url));
mkdirSync(OUT, { recursive: true });

const TITLES = {
  "apricot-light": "Apricot light",
  "apricot-dark": "Apricot dark",
  "classic-light": "Classic light",
  "classic-dark": "Classic dark",
};

function lookPanel(look) {
  const c = lookColours(look);
  const apricot = look.startsWith("apricot");
  const shadow = apricot
    ? look.endsWith("dark")
      ? "0 1px 2px rgba(0,0,0,.5), 0 3px 8px rgba(0,0,0,.35)"
      : "0 1px 2px rgba(94,55,37,.16), 0 3px 8px rgba(94,55,37,.12)"
    : "none";
  const border = apricot ? "transparent" : c["outline-variant"];
  const desk = apricot ? null : look.endsWith("dark") ? c["surface-container-lowest"] : c["surface-container"];
  const cells = (fn) => ICONS.map((icon) => `<td>${fn(icon)}</td>`).join("");
  const at = (size, parts) => (icon) => svg(icon, { size, parts });
  const onDesk = (icon) =>
    `<span class="desk" style="box-shadow:${shadow};border-color:${border};border-radius:${LOOKS[look].radius * (40 / 24)}px">${svg(icon, { size: 40 })}</span>`;
  const rows = [
    ["12 px, Settings lists", c["surface-container-low"], cells(at(12))],
    ["14 px, title bar", c["surface-container"], cells(at(14))],
    ["16 px, Start and taskbar", c["surface-container-high"], cells(at(16))],
    ["22 px, Start pins", c["surface-container-highest"], cells(at(22))],
    ...(apricot
      ? [
          ["40 px desktop, sky", c["wall-sky-2"], cells(onDesk)],
          ["40 px desktop, hills", c["wall-hill-3"], cells(onDesk)],
        ]
      : [["40 px desktop", desk, cells(onDesk)]]),
    ["48 px, the drawing", c.surface, cells(at(48))],
    ["16 px, silhouette only", c["surface-container-high"], cells(at(16, "figure"))],
    ["40 px, silhouette only", c.surface, cells(at(40, "figure"))],
  ];
  return `<section class="${look}" style="background:${c.surface};color:${c["on-surface"]}">
  <h2>${TITLES[look]}</h2>
  <table>
    <tr><th></th>${ICONS.map((i) => `<th class="name">${i.name}</th>`).join("")}</tr>
    ${rows.map(([label, bg, tds]) => `<tr style="background:${bg}"><th class="row">${label}</th>${tds}</tr>`).join("\n    ")}
  </table>
</section>`;
}

// The real-pixel check: all 17 at 16 and 12 px in every look, at DPR 1.
function pixelPanel() {
  return Object.keys(LOOKS)
    .map((look) => {
      const c = lookColours(look);
      const strip = (size) => ICONS.map((i) => svg(i, { size })).join("");
      return `<div class="${look} strip" style="background:${c["surface-container-high"]};color:${c["on-surface"]}"><b>${TITLES[look]}</b><span>${strip(16)}</span><span>${strip(12)}</span></div>`;
    })
    .join("");
}

const css = `
* { box-sizing: border-box; margin: 0; }
body { font: 12px/1.3 system-ui, sans-serif; background: #fff; }
${Object.keys(LOOKS).map((l) => `.${l} {\n  ${tokenCss(l)}\n}`).join("\n")}
section { padding: 16px 20px 20px; }
h2 { font-size: 16px; margin: 0 0 10px; }
table { border-collapse: collapse; }
th.name { width: 64px; font-weight: 600; font-size: 10.5px; vertical-align: bottom; padding: 0 2px 6px; text-align: center; }
th.row { text-align: left; font-weight: 500; padding: 0 12px 0 8px; width: 150px; white-space: nowrap; font-size: 11px; }
td { text-align: center; vertical-align: middle; height: 60px; }
td svg { display: inline-block; vertical-align: middle; }
.desk { display: inline-block; width: 40px; height: 40px; border: 1px solid; overflow: hidden; }
.desk svg { display: block; margin: -1px; }
.strip { display: flex; align-items: center; gap: 24px; padding: 10px 16px; }
.strip b { width: 110px; font-weight: 600; }
.strip span { display: flex; gap: 8px; align-items: center; }
`;

const page = (body) => `<!doctype html><meta charset="utf-8"><style>${css}</style><body>${body}</body>`;

const browser = await chromium.launch(executablePath ? { executablePath } : {});
async function shoot(html, file, dpr, width, height = 400) {
  const ctx = await browser.newContext({ deviceScaleFactor: dpr, viewport: { width, height } });
  const p = await ctx.newPage();
  await p.setContent(page(html));
  await p.screenshot({ path: OUT + file, fullPage: true });
  await ctx.close();
}
for (const look of Object.keys(LOOKS)) await shoot(lookPanel(look), `pack-${tag}-${look}.png`, 2, 1290);
await shoot(pixelPanel(), `pack-${tag}-pixels-dpr1.png`, 1, 1040, 100);
await browser.close();
process.stdout.write(`wrote sheets/pack-${tag}-*.png\n`);
