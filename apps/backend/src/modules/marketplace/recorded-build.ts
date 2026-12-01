import { posix } from "path";
import { z } from "zod";

import { appEntrySchema, MAX_APP_STYLES, sharedKitSchema, styleSchema } from "./catalog";
import type { InstalledRow } from "./marketplace.service";

export function isAppId(id: string): boolean {
  return /^[a-z][a-z0-9-]{1,39}$/.test(id);
}

export interface RecordedApp {
  entry: string;
  styles: string[];
  sharedKit: number | null;
  background: boolean;
  commandSources: boolean;
}

export const recordedKitApp = z.strictObject({
  entry: appEntrySchema,
  styles: z.array(styleSchema).max(MAX_APP_STYLES),
  sharedKit: sharedKitSchema,
  background: z.literal(true).optional(),
  commandSources: z.literal(true).optional(),
});

export function recordedBuild(
  row: Pick<InstalledRow, "id" | "entry" | "entries">,
): { output: string; entries: ReadonlyMap<string, RecordedApp> } | null {
  if (row.entries == null) {
    return {
      output: posix.dirname(row.entry),
      entries: new Map([
        [
          row.id,
          {
            entry: posix.basename(row.entry),
            styles: [],
            sharedKit: null,
            background: false,
            commandSources: false,
          },
        ],
      ]),
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(row.entries);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const entries = new Map<string, RecordedApp>();
  for (const [id, value] of Object.entries(parsed)) {
    if (!isAppId(id)) return null;
    if (typeof value === "string") {
      if (!appEntrySchema.safeParse(value).success) return null;
      entries.set(id, {
        entry: posix.normalize(value),
        styles: [],
        sharedKit: null,
        background: false,
        commandSources: false,
      });
      continue;
    }
    const kit = recordedKitApp.safeParse(value);
    if (!kit.success) return null;
    entries.set(id, {
      entry: posix.normalize(kit.data.entry),
      styles: kit.data.styles.map((p) => posix.normalize(p)),
      sharedKit: kit.data.sharedKit,
      background: kit.data.background === true,
      commandSources: kit.data.commandSources === true,
    });
  }
  return { output: row.entry, entries };
}
