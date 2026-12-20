import { lazy } from "react";
import { CalendarIcon } from "@imbatranim/ui";
import type { AddonManifest } from "@imbatranim/core";
import { CalendarBackground } from "./CalendarBackground";

export const manifest: AddonManifest = {
  id: "calendar",
  name: "Calendar",
  description: "Month, week and agenda views, recurring events, reminders, ICS import/export",
  meta: ["events", "schedule", "agenda", "reminders", "month", "week", "recurring", "repeat", "ics", "ical"],
  icon: CalendarIcon,
  component: lazy(() => import("./Calendar").then((m) => ({ default: m.Calendar }))),
  multiInstance: false,
  defaultSize: { width: 720, height: 560 },
  minSize: { width: 520, height: 400 },
  background: CalendarBackground,
  widgets: [
    {
      id: "agenda",
      name: "Today's agenda",
      component: lazy(() => import("./AgendaWidget").then((m) => ({ default: m.AgendaWidget }))),
      defaultSize: { width: 230, height: 118 },
    },
  ],
};
