import { lazy } from "react";
import { StickyNotesIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "sticky-notes",
  name: "Sticky Notes",
  description: "Notes that live on the desktop, and a window to manage them",
  meta: ["post-it", "memo", "note", "desktop", "scrap"],
  icon: StickyNotesIcon,
  component: lazy(() => import("./StickyNotes").then((m) => ({ default: m.StickyNotes }))),
  desktopLayer: lazy(() => import("./DesktopNotes").then((m) => ({ default: m.DesktopNotes }))),
  multiInstance: true,
  defaultSize: { width: 360, height: 420 },
  minSize: { width: 300, height: 260 },
};
