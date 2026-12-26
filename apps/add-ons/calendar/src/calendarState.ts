import dayjs, { type Dayjs } from "dayjs";
import { firstView, type ViewMode } from "./firstView";

const VIEWS: readonly string[] = ["month", "week", "agenda"] satisfies ViewMode[];
const DAY = "YYYY-MM-DD";

/** What a Calendar window keeps across a reload: its view, and the day it is at. */
export function calendarState(view: ViewMode, at: Dayjs): object {
  return { view, date: at.format(DAY) };
}

/** The view and day a kept state names. Anything it doesn't name is as in a new window: today, in the first view. */
export function calendarStateFrom(kept: Record<string, unknown> | null): { view: ViewMode; at: Dayjs } {
  const view = VIEWS.includes(kept?.view as string) ? (kept?.view as ViewMode) : firstView();
  const at = typeof kept?.date === "string" ? dayjs(kept.date) : null;
  // dayjs turns February 31 into March, so only a day that reads back the same is one.
  return { view, at: at?.isValid() && at.format(DAY) === kept?.date ? at : dayjs() };
}
