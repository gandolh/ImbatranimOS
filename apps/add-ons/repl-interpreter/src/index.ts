import { lazy } from "react";
import { TerminalIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";
import { notifySwitchSource } from "./lib/commandNotify";

export const manifest: AddonManifest = {
  id: "terminal",
  name: "Terminal",
  description: "A real shell on the machine",
  meta: ["shell", "terminal", "bash", "console", "command line"],
  icon: TerminalIcon,
  component: lazy(() => import("./Terminal").then((m) => ({ default: m.Terminal }))),
  multiInstance: true,
  defaultSize: { width: 700, height: 460 },
  minSize: { width: 400, height: 240 },
  commandSources: [notifySwitchSource],
};
