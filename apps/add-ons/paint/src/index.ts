import { lazy } from "react";
import { PaintIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "paint",
  name: "Paint",
  description: "Draw, annotate and edit images: pencil to crop, PNG and JPEG",
  meta: ["paint", "draw", "image", "editor", "canvas", "crop", "bitmap", "sketch"],
  icon: PaintIcon,
  component: lazy(() => import("./Paint").then((m) => ({ default: m.Paint }))),
  multiInstance: true,
  defaultSize: { width: 900, height: 640 },
  minSize: { width: 640, height: 420 },
};
