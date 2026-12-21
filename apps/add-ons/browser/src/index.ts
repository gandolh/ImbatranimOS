import { lazy } from "react";
import { BrowserIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "browser",
  name: "Browser",
  description: "Browse the web through this machine",
  meta: ["web", "internet", "www", "google", "youtube", "chrome", "firefox", "url"],
  icon: BrowserIcon,
  component: lazy(() => import("./Browser").then((m) => ({ default: m.Browser }))),
  multiInstance: false,
  defaultSize: { width: 1024, height: 720 },
  minSize: { width: 420, height: 320 },
};
