import { lazy } from "react";
import { SettingsIcon } from "@imbatranim/ui";
import { manifest as stickyNotes } from "@imbatranim/sticky-notes";
import { manifest as browser } from "@imbatranim/browser";
import { manifest as notepad } from "@imbatranim/notepad";
import { manifest as terminal } from "@imbatranim/repl-interpreter";
import { manifest as fileManager } from "@imbatranim/file-manager";
import { manifest as systemMonitor } from "@imbatranim/system-monitor";
import { manifest as snippingTool } from "@imbatranim/snipping-tool";
import { manifest as calculator } from "@imbatranim/calculator";
import { manifest as clock } from "@imbatranim/clock";
import { manifest as calendar } from "@imbatranim/calendar";
import { manifest as imageViewer } from "@imbatranim/image-viewer";
import { manifest as mediaPlayer } from "@imbatranim/media-player";
import { manifest as codeEditor, diffManifest as diff } from "@imbatranim/code-editor";
import { manifest as paint } from "@imbatranim/paint";
import { manifest as logs } from "@imbatranim/logs";
import type { AddonManifest, AppConfig } from "./contract";
import { COMMAND_SOURCES, registerCommandSource } from "./shared/commands/CommandSourcesRegistry";
import { themedIcon } from "./modules/linux-windows/themeIcon";

const settings: AddonManifest = {
  id: "settings",
  name: "Settings",
  description: "System settings and appearance",
  meta: ["config", "appearance", "background", "wallpaper", "theme"],
  icon: SettingsIcon,
  component: lazy(() => import("./modules/settings/Settings").then((m) => ({ default: m.Settings }))),
  multiInstance: false,
  defaultSize: { width: 680, height: 724 },
  minSize: { width: 360, height: 400 },
};

const MANIFESTS: AddonManifest[] = [
  stickyNotes,
  browser,
  notepad,
  settings,
  terminal,
  fileManager,
  systemMonitor,
  snippingTool,
  calculator,
  clock,
  calendar,
  imageViewer,
  mediaPlayer,
  codeEditor,
  diff,
  paint,
  logs,
];

/**
 * The names each built-in app's icon has in a Linux icon theme: our file name, then the aliases
 * (research-linux-icon-themes.md, section 2). Paint, Diff and Code Editor have no name a community theme carries, so
 * they always show our own drawing. Another app's id is never asked for: the app would show that app's icon.
 */
export const THEME_ICON_NAMES: Record<string, readonly string[]> = {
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
};

/** The icon changes here and nowhere else: the places that draw `app.icon` know nothing of icon themes. */
export const APP_REGISTRY: AppConfig[] = MANIFESTS.map((m) => ({
  ...m,
  icon: themedIcon(m.icon, THEME_ICON_NAMES[m.id] ?? []),
}));

for (const m of MANIFESTS) {
  for (const source of m.commandSources ?? []) {
    if (!COMMAND_SOURCES.find((s) => s.group === source.group)) {
      registerCommandSource(source, m.id);
    }
  }
}
