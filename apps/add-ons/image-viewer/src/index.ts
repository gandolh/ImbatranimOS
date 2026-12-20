import { lazy } from "react";
import { ImageViewerIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "image-viewer",
  name: "Image Viewer",
  description: "View images with zoom, rotate, and folder navigation",
  meta: ["image", "photo", "picture", "view", "zoom", "rotate", "png", "jpg", "gif", "svg"],
  icon: ImageViewerIcon,
  component: lazy(() => import("./ImageViewer").then((m) => ({ default: m.ImageViewer }))),
  opens: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif", "ico"],
  readsOpenedFolder: true,
  multiInstance: true,
  defaultSize: { width: 640, height: 560 },
  minSize: { width: 320, height: 260 },
};
