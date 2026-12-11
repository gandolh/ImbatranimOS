export type ViewMode = "month" | "week" | "agenda";

/** The view a new Calendar window opens on. On a phone a month's cells have no room for an event's name. */
export function firstView(): ViewMode {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "month";
  return window.matchMedia("(max-width: 599px)").matches ? "agenda" : "month";
}
