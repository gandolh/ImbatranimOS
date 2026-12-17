import { lazy } from "react";
import { LogsIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";
import { APP_NAME } from "./appName";

export const manifest: AddonManifest = {
  id: "logs",
  name: APP_NAME,
  description: "What this machine has been doing, and who has tried to sign in",
  meta: ["log", "audit", "security", "events", "history", "syslog", "journal"],
  icon: LogsIcon,
  component: lazy(() => import("./Logs").then((m) => ({ default: m.Logs }))),
  multiInstance: false,
  defaultSize: { width: 720, height: 460 },
  minSize: { width: 560, height: 320 },
};
