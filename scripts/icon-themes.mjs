// Writes the app icon pack as Linux icon themes, one per look, from the drawings in design/icon-pack. The image build
// runs it into /usr/local/share/icons: `node scripts/icon-themes.mjs <folder>`.
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { ICONS, LOOKS } from "../design/icon-pack/tools/pack.mjs";

export const THEMES = [
  { folder: "ImbatranimOS-Apricot-Light", title: "Apricot Light", comment: "Apricot light", look: "apricot-light" },
  { folder: "ImbatranimOS-Apricot-Dark", title: "Apricot Dark", comment: "Apricot dark", look: "apricot-dark" },
  { folder: "ImbatranimOS-Classic", title: "Classic", comment: "Classic", look: "classic-light" },
  // Classic has one set of colours for both modes, so its dark theme is a link to the light one's drawings.
  {
    folder: "ImbatranimOS-Classic-Dark",
    title: "Classic Dark",
    comment: "Classic dark",
    linkTo: "ImbatranimOS-Classic",
  },
];

// Each app's file name (the icon naming specification's where it has one) and the other names apps ask for. Only role
// names, never another app's id, so a Linux app keeps its own icon. Paint, Diff and Code Editor have names of our own,
// so no other theme answers for them.
export const NAMES = {
  terminal: ["utilities-terminal", "terminal"],
  settings: ["preferences-system"],
  "file-manager": ["system-file-manager", "file-manager"],
  calculator: ["accessories-calculator", "calculator"],
  notepad: ["accessories-text-editor", "text-editor"],
  "system-monitor": ["utilities-system-monitor"],
  "snipping-tool": ["accessories-screenshot-tool", "accessories-screenshot", "applets-screenshooter"],
  browser: ["web-browser", "internet-web-browser"],
  calendar: ["office-calendar", "calendar"],
  clock: ["accessories-clock", "clock"],
  "image-viewer": ["multimedia-photo-viewer", "image-viewer"],
  "media-player": ["multimedia-video-player", "multimedia-audio-player", "video-player"],
  logs: ["utilities-log-viewer", "logviewer"],
  "sticky-notes": ["accessories-notes", "sticky-notes"],
  paint: ["imbatranim-paint"],
  diff: ["imbatranim-diff"],
  "code-editor": ["imbatranim-code-editor"],
};

// A file has no CSS around it, so the look's colours are written in and the tile's corner is `rx`.
function drawing(icon, look) {
  const colours = LOOKS[look];
  const tile = `<rect width="24" height="24" rx="${colours.radius}" fill="var(--k-icon-${icon.hue})"/>`;
  const body = (tile + icon.figure() + icon.detail(icon.hue)).replace(/var\(--k-icon-([a-z-]+)\)/g, (_, token) => {
    const [name, shade = "tile"] = token.split("-");
    const colour = colours[token] ?? colours.hues[name]?.[shade];
    if (!colour) throw new Error(`${icon.id}: ${look} has no colour for ${token}`);
    return colour;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48">${body}</svg>\n`;
}

function index(theme) {
  return `[Icon Theme]
Name=ImbatranimOS ${theme.title}
Comment=The ImbatranimOS app icons, ${theme.comment}
Inherits=hicolor
Example=utilities-terminal
Directories=scalable/apps

[scalable/apps]
Size=48
MinSize=8
MaxSize=512
Type=Scalable
Context=Applications
`;
}

export function writeThemes(out) {
  for (const theme of THEMES) {
    const root = path.join(out, theme.folder);
    mkdirSync(root, { recursive: true });
    writeFileSync(path.join(root, "index.theme"), index(theme));
    if (theme.linkTo) {
      symlinkSync(`../${theme.linkTo}/scalable`, path.join(root, "scalable"));
      continue;
    }
    const apps = path.join(root, "scalable", "apps");
    mkdirSync(apps, { recursive: true });
    for (const icon of ICONS) {
      const names = NAMES[icon.id];
      if (!names) throw new Error(`${icon.id} has no icon name`);
      const [file, ...aliases] = names;
      writeFileSync(path.join(apps, `${file}.svg`), drawing(icon, theme.look));
      for (const alias of aliases) symlinkSync(`${file}.svg`, path.join(apps, `${alias}.svg`));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out] = process.argv.slice(2);
  if (!out) {
    console.error("usage: node scripts/icon-themes.mjs <folder>");
    process.exit(2);
  }
  writeThemes(out);
}
