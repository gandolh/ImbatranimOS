import type { SystemHandle } from "@imbatranim/ui";
import { importEvents } from "./api/calendarApi";
import { LEGACY_KEY, describeMigration, readLegacyCalendarState } from "./legacyCalendarState";

let attempted = false;

export async function migrateLegacyCalendar(system: SystemHandle): Promise<boolean> {
  if (attempted) return false;
  attempted = true;

  let raw: string | null;
  try {
    raw = localStorage.getItem(LEGACY_KEY);
  } catch {
    return false;
  }
  if (raw === null) return false;

  const legacy = readLegacyCalendarState(raw);
  if (legacy === null || legacy.events.length === 0) {
    forgetLegacyKey();
    return false;
  }

  try {
    const result = await importEvents(system.http, legacy.events, true);
    if (result.imported === 0) return false;

    forgetLegacyKey();
    system.notify({
      title: "Calendar moved into your computer",
      body: describeMigration(result.imported),
      level: "success",
    });
    if (legacy.skipped > 0) {
      system.notify({
        title: "Some old events were skipped",
        body: `${legacy.skipped} entr${legacy.skipped === 1 ? "y was" : "ies were"} unreadable and could not be moved.`,
        level: "warning",
      });
    }
    return true;
  } catch {
    attempted = false;
    return false;
  }
}

function forgetLegacyKey(): void {
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // Harmless: the server refuses a second onlyIfEmpty import anyway.
  }
}
