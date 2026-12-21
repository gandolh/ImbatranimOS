// The icon pack as data: the tokens for the four looks and the 17 drawings, built to design/icon-pack/DESIGN.md.
// Nothing here ships. The sheet and the audit read it, and step 5 of brief 131 ports the drawings to the kit.

export const HUES = ["apricot", "rose", "butter", "sage", "sky", "graphite"];

// Per look: paper and screen (the two figure colours), the tile's corner, and per hue the tile, the deep shade
// (details on paper) and the pastel (marks on a screen). Checked by audit.mjs; DESIGN.md's frontmatter holds the same.
export const LOOKS = {
  "apricot-light": {
    paper: "#fffdf9",
    screen: "#1a120e",
    radius: 6,
    hues: {
      apricot: { tile: "#a14b23", deep: "#a14b23", pastel: "#f2a97e" },
      rose: { tile: "#b23656", deep: "#b23656", pastel: "#eea6b5" },
      butter: { tile: "#7f5f1a", deep: "#7f5f1a", pastel: "#f3d27a" },
      sage: { tile: "#4e6c48", deep: "#4e6c48", pastel: "#a9c9a4" },
      sky: { tile: "#376890", deep: "#376890", pastel: "#a7c7e7" },
      graphite: { tile: "#726156", deep: "#726156", pastel: "#f2a97e" },
    },
  },
  "apricot-dark": {
    paper: "#fffdf9",
    screen: "#1a120e",
    radius: 6,
    hues: {
      apricot: { tile: "#ca7049", deep: "#a14b23", pastel: "#f2a97e" },
      rose: { tile: "#dd5d79", deep: "#b23656", pastel: "#eea6b5" },
      butter: { tile: "#a48342", deep: "#7f5f1a", pastel: "#f3d27a" },
      sage: { tile: "#71906b", deep: "#4e6c48", pastel: "#a9c9a4" },
      sky: { tile: "#5b8db8", deep: "#376890", pastel: "#a7c7e7" },
      graphite: { tile: "#978579", deep: "#726156", pastel: "#f2a97e" },
    },
  },
  "classic-light": {
    paper: "#ffffff",
    screen: "#16161a",
    radius: 0,
    hues: {
      apricot: { tile: "#ca5500", deep: "#b13e00", pastel: "#f9812d" },
      rose: { tile: "#dc3c53", deep: "#c21e3f", pastel: "#ff7785" },
      butter: { tile: "#967500", deep: "#805f00", pastel: "#c19e30" },
      sage: { tile: "#208a4c", deep: "#007437", pastel: "#52b574" },
      sky: { tile: "#3373ec", deep: "#1d5dd4", pastel: "#60a4ff" },
      graphite: { tile: "#787980", deep: "#63646b", pastel: "#f9812d" },
    },
  },
};
LOOKS["classic-dark"] = LOOKS["classic-light"];

const v = (name) => `var(--k-icon-${name})`;

// Shapes. Every figure is paper or screen; every detail is the hue's deep shade (on paper) or its pastel or paper
// (on a screen).
const rect = (x, y, w, h, rx, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;
const circle = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
const fillPath = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, stroke, width, cap = "round") =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;

// Strokes, in grid units (DESIGN.md, Shapes and strokes).
const FIGURE_LINE = 2.5;
const MARK = 2;
const TEXT_LINE = 1.5;

// The screen: the landscape keyline widened to the margin, for the apps that show live output.
const SCREEN = rect(3, 5, 18, 14, 2, v("screen"));

// A circle of radius r at (cx, cy) with a round bite of radius br at (bx, by) taken out of its edge.
function circleWithBite(cx, cy, r, bx, by, br) {
  const d = Math.hypot(bx - cx, by - cy);
  const a = (d * d + r * r - br * br) / (2 * d);
  const h = Math.sqrt(r * r - a * a);
  const ux = (bx - cx) / d;
  const uy = (by - cy) / d;
  const mx = cx + a * ux;
  const my = cy + a * uy;
  const p1 = [mx - h * uy, my + h * ux];
  const p2 = [mx + h * uy, my - h * ux];
  const f = (n) => +n.toFixed(2);
  return `M${f(p1[0])} ${f(p1[1])}A${r} ${r} 0 1 1 ${f(p2[0])} ${f(p2[1])}A${br} ${br} 0 0 0 ${f(p1[0])} ${f(p1[1])}Z`;
}

function gear() {
  const teeth = [];
  for (let i = 0; i < 8; i++) {
    teeth.push(`<rect x="10.4" y="3.6" width="3.2" height="4" rx=".8" fill="${v("paper")}" transform="rotate(${i * 45} 12 12)"/>`);
  }
  return circle(12, 12, 6.2, v("paper")) + teeth.join("");
}

// The 17 icons: hue, keyline, the figure, the details. `figure` alone is the silhouette check.
export const ICONS = [
  {
    id: "terminal",
    name: "Terminal",
    hue: "graphite",
    keyline: "screen",
    figure: () => SCREEN,
    detail: (h) => line("M6.5 9l4 3-4 3", v(`${h}-pastel`), MARK) + rect(12, 13.75, 5.5, 2.25, 0.5, v("paper")),
  },
  {
    id: "settings",
    name: "Settings",
    hue: "graphite",
    keyline: "circle",
    figure: gear,
    detail: (h) => circle(12, 12, 2.4, v(`${h}-deep`)),
  },
  {
    id: "file-manager",
    name: "File Manager",
    hue: "apricot",
    keyline: "landscape",
    figure: () =>
      fillPath("M4 9V7Q4 5.5 5.5 5.5H9.3Q9.9 5.5 10.3 5.9L11.9 7.5H4Z", v("paper")) + rect(4, 7, 16, 12, 1.5, v("paper")),
    detail: (h) => line("M4 10.75H20", v(`${h}-deep`), TEXT_LINE, "butt"),
  },
  {
    id: "paint",
    name: "Paint",
    hue: "apricot",
    keyline: "circle",
    figure: () => fillPath(circleWithBite(12, 12, 8, 18.6, 15.6, 3), v("paper")),
    detail: (h) =>
      circle(8.1, 12.6, 1.6, v(`${h}-deep`)) + circle(9.6, 8, 1.6, v(`${h}-deep`)) + circle(14.2, 7.8, 1.6, v(`${h}-deep`)),
  },
  {
    id: "snipping-tool",
    name: "Snipping Tool",
    hue: "apricot",
    keyline: "circle",
    figure: () =>
      line("M9.9 14.4L16.4 4.6M14.1 14.4L7.6 4.6", v("paper"), FIGURE_LINE) +
      `<circle cx="8" cy="16.6" r="2.75" fill="none" stroke="${v("paper")}" stroke-width="${FIGURE_LINE}"/>` +
      `<circle cx="16" cy="16.6" r="2.75" fill="none" stroke="${v("paper")}" stroke-width="${FIGURE_LINE}"/>`,
    detail: () => "",
  },
  {
    id: "calendar",
    name: "Calendar",
    hue: "rose",
    keyline: "square",
    figure: () => rect(5, 6, 14, 14, 1.5, v("paper")) + rect(8, 4, 2.25, 4, 1.1, v("paper")) + rect(13.75, 4, 2.25, 4, 1.1, v("paper")),
    detail: (h) => {
      const d = v(`${h}-deep`);
      let dots = "";
      for (const y of [12.5, 16]) for (const x of [7.25, 11.25, 15.25]) dots += rect(x, y, 1.5, 1.5, 0.3, d);
      return line("M5 10H19", d, TEXT_LINE, "butt") + dots;
    },
  },
  {
    id: "image-viewer",
    name: "Image Viewer",
    hue: "rose",
    keyline: "landscape",
    figure: () => rect(4, 6, 16, 12, 1.5, v("paper")),
    detail: (h) =>
      fillPath("M5.5 16.5L9.5 11.2 12.5 14.6 14.6 12.4 18.5 16.5Z", v(`${h}-deep`)) + circle(15.6, 9.4, 1.6, v(`${h}-deep`)),
  },
  {
    id: "media-player",
    name: "Media Player",
    hue: "rose",
    keyline: "circle",
    figure: () =>
      `<path d="M8.6 6.6L18.4 12 8.6 17.4Z" fill="${v("paper")}" stroke="${v("paper")}" stroke-width="${FIGURE_LINE}" stroke-linejoin="round"/>`,
    detail: () => "",
  },
  {
    id: "sticky-notes",
    name: "Sticky Notes",
    hue: "butter",
    keyline: "square",
    figure: () => fillPath("M6.5 5H17.5Q19 5 19 6.5V14L14 19H6.5Q5 19 5 17.5V6.5Q5 5 6.5 5Z", v("paper")),
    detail: (h) =>
      fillPath("M19 14H15.5Q14 14 14 15.5V19Z", v(`${h}-deep`)) +
      line("M8 9H16M8 12.25H13", v(`${h}-deep`), TEXT_LINE),
  },
  {
    id: "clock",
    name: "Clock",
    hue: "butter",
    keyline: "circle",
    figure: () => circle(12, 12, 8, v("paper")),
    detail: (h) => line("M12 7.2V12L15.4 13.9", v(`${h}-deep`), MARK),
  },
  {
    id: "calculator",
    name: "Calculator",
    hue: "butter",
    keyline: "square",
    figure: () => [4.5, 12.75].flatMap((y) => [4.5, 12.75].map((x) => rect(x, y, 6.75, 6.75, 1.5, v("paper")))).join(""),
    detail: (h) =>
      line(
        "M7.875 6.75V9.25M6.625 8H9.125M14.875 8H17.375M6.995 15.245L8.755 17.005M8.755 15.245L6.995 17.005M14.875 15.3H17.375M14.875 17H17.375",
        v(`${h}-deep`),
        TEXT_LINE,
      ),
  },
  {
    id: "notepad",
    name: "Notepad",
    hue: "sage",
    keyline: "portrait",
    figure: () => rect(6, 4, 12, 16, 1.5, v("paper")),
    detail: (h) => {
      const d = v(`${h}-deep`);
      return (
        [8.4, 10.8, 13.2, 15.6].map((x) => circle(x, 6.6, 0.85, d)).join("") +
        line("M8.75 10.5H15.25M8.75 13.5H15.25M8.75 16.5H12.75", d, TEXT_LINE)
      );
    },
  },
  {
    id: "system-monitor",
    name: "System Monitor",
    hue: "sage",
    keyline: "screen",
    figure: () => SCREEN,
    detail: (h) => line("M5.75 13H8.25L10.25 8.75 13.25 16.25 15.1 11.5 16.4 13H18.25", v(`${h}-pastel`), MARK),
  },
  {
    id: "code-editor",
    name: "Code Editor",
    hue: "sage",
    keyline: "landscape",
    figure: () => line("M8.75 7.5L4.5 12 8.75 16.5M15.25 7.5L19.5 12 15.25 16.5M13.4 6.4L10.6 17.6", v("paper"), FIGURE_LINE),
    detail: () => "",
  },
  {
    id: "browser",
    name: "Browser",
    hue: "sky",
    keyline: "circle",
    figure: () => circle(12, 12, 8, v("paper")),
    detail: (h) =>
      `<ellipse cx="12" cy="12" rx="3.4" ry="8" fill="none" stroke="${v(`${h}-deep`)}" stroke-width="${TEXT_LINE}"/>` +
      line("M4 12H20", v(`${h}-deep`), TEXT_LINE, "butt"),
  },
  {
    id: "logs",
    name: "Logs",
    hue: "sky",
    keyline: "screen",
    figure: () => SCREEN,
    detail: (h) =>
      [8.75, 12, 15.25].map((y) => circle(6.75, y, 1.1, v(`${h}-pastel`))).join("") +
      line("M9.5 8.75H17.5M9.5 12H15.5M9.5 15.25H16.75", v("paper"), TEXT_LINE),
  },
  {
    id: "diff",
    name: "Diff",
    hue: "sky",
    keyline: "landscape",
    figure: () => rect(4, 5, 7.25, 14, 1.5, v("paper")) + rect(12.75, 5, 7.25, 14, 1.5, v("paper")),
    detail: (h) => line("M6.5 12H8.75M15.25 12H17.5M16.375 10.875V13.125", v(`${h}-deep`), MARK),
  },
];

// One icon as a standalone SVG. `parts` picks what is drawn: "all", or "figure" for the silhouette check.
export function svg(icon, { size = 24, parts = "all" } = {}) {
  const tile = `<rect width="24" height="24" fill="${v(icon.hue)}"/>`;
  const body = icon.figure() + (parts === "all" ? icon.detail(icon.hue) : "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" style="border-radius:var(--k-icon-corner,25%)" aria-hidden="true">${tile}${body}</svg>`;
}

// The tokens of one look as CSS custom properties.
export function tokenCss(look) {
  const t = LOOKS[look];
  const lines = [`--k-icon-paper: ${t.paper};`, `--k-icon-screen: ${t.screen};`, `--k-icon-corner: ${t.radius ? "25%" : "0"};`];
  for (const h of HUES) {
    const c = t.hues[h];
    lines.push(`--k-icon-${h}: ${c.tile};`, `--k-icon-${h}-deep: ${c.deep};`, `--k-icon-${h}-pastel: ${c.pastel};`);
  }
  return lines.join("\n  ");
}
