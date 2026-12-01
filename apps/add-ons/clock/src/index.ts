import { lazy } from "react";
import { Clock as ClockIcon } from "lucide-react";
import type { AddonManifest } from "@imbatranim/core";
import { ClockBackground } from "./ClockBackground";
import { ClockWidget } from "./ClockWidget";

export const manifest: AddonManifest = {
  id: "clock",
  name: "Clock",
  description: "World clocks, stopwatch, timer, and alarms",
  meta: ["time", "world clock", "timezone", "stopwatch", "timer", "alarm", "countdown"],
  icon: ClockIcon,
  component: lazy(() => import("./Clock").then((m) => ({ default: m.Clock }))),
  multiInstance: false,
  defaultSize: { width: 380, height: 560 },
  minSize: { width: 300, height: 420 },
  background: ClockBackground,
  widgets: [{ id: "clock", name: "Clock", component: ClockWidget, defaultSize: { width: 180, height: 76 } }],
};
