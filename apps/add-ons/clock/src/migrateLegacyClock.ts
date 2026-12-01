import type { SystemHandle } from "@imbatranim/ui";
import { importClockState } from "./api/clockApi";
import { LEGACY_KEY, describeMigration, readLegacyClockState } from "./legacyClockState";

let attempted = false;

export async function migrateLegacyClockState(system: SystemHandle): Promise<boolean> {
  if (attempted) return false;
  attempted = true;

  let raw: string | null;
  try {
    raw = localStorage.getItem(LEGACY_KEY);
  } catch {
    return false;
  }
  if (raw === null) return false;

  const legacy = readLegacyClockState(raw);
  if (legacy === null || legacy.worldClocks.length + legacy.alarms.length === 0) {
    forgetLegacyKey();
    return false;
  }

  try {
    const result = await importClockState(system.http, {
      worldClocks: legacy.worldClocks,
      alarms: legacy.alarms,
    });
    if (!result.imported) return false;

    forgetLegacyKey();
    system.notify({
      title: "Clock data moved into your computer",
      body: describeMigration(result.worldClocks, result.alarms),
      level: "success",
    });
    if (legacy.skipped > 0) {
      system.notify({
        title: "Some old clock entries were skipped",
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
    // A browser that refuses to remove it will simply be asked again; the server
    // refuses a second import either way.
  }
}
