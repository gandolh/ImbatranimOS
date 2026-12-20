import { lazy } from "react";
import { SystemMonitorIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";

export const manifest: AddonManifest = {
  id: "system-monitor",
  name: "System Monitor",
  description: "Live CPU, memory, disk, and process stats",
  meta: ["cpu", "ram", "memory", "disk", "processes", "htop", "monitor", "activity"],
  icon: SystemMonitorIcon,
  component: lazy(() => import("./SystemMonitor").then((m) => ({ default: m.SystemMonitor }))),
  multiInstance: false,
  defaultSize: { width: 560, height: 480 },
  minSize: { width: 420, height: 360 },
  widgets: [
    {
      id: "stats",
      name: "System stats",
      component: lazy(() => import("./StatsWidget").then((m) => ({ default: m.StatsWidget }))),
      defaultSize: { width: 220, height: 118 },
    },
  ],
};
