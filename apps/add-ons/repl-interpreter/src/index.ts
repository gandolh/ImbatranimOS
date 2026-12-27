import { lazy } from "react";
import { TerminalIcon, type CommandSource } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";
import { notifySwitchSource } from "./lib/commandNotify";
import { screenReaderSwitchSource } from "./lib/screenReader";
import { closedShells } from "./hooks/closedShells";

/** A Terminal window that was closed without a connection still has its shell on the server: ask for its end. */
const endWhatIsLeft = () => {
  if (closedShells().length > 0) void import("./hooks/endClosedShells").then((m) => m.endClosedShells());
};
if (typeof window !== "undefined") {
  window.addEventListener("online", endWhatIsLeft);
  endWhatIsLeft();
}

const SWITCHES = [notifySwitchSource, screenReaderSwitchSource];

/** The desktop takes one source for each group, so the switches share this one; each acts on its own row only. */
const switchSource: CommandSource = {
  group: "Terminal",
  search: async (query, ctx) => (await Promise.all(SWITCHES.map((s) => s.search(query, ctx)))).flat(),
  activate: (item) => {
    for (const s of SWITCHES) s.activate(item);
  },
};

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
  commandSources: [switchSource],
};
