import { lazy } from "react";
import { Scissors } from "lucide-react";
import type { AddonManifest } from "@imbatranim/core";
import { APP_NAME } from "./appName";

export const manifest: AddonManifest = {
  id: "snipping-tool",
  name: APP_NAME,
  description: "Capture, annotate, and save a screenshot of the desktop",
  meta: ["screenshot", "capture", "snip", "grab", "annotate", "redact", "pixelate"],
  icon: Scissors,
  component: lazy(() => import("./SnippingTool").then((m) => ({ default: m.SnippingTool }))),
  multiInstance: false,
  defaultSize: { width: 380, height: 320 },
  minSize: { width: 300, height: 260 },
};
