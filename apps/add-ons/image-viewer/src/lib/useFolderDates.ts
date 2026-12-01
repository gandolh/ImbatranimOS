import { useEffect, useMemo, useState } from "react";
import type { SystemHandle } from "@imbatranim/ui";
import { readRange } from "../api/readRange";
import type { FsEntry } from "../api/types";
import { readExif } from "./exifDate";
import { groupByDay, modifiedDate, type DayGroup } from "./groupByDay";
import { READ_CONCURRENCY, mapLimit } from "./pool";

export type Preview = { url: string; orientation: number };

export type FolderDates = {
  groups: DayGroup[];
  reading: boolean;
  done: number;
  total: number;
  previews: ReadonlyMap<string, Preview | null>;
};

const NO_PREVIEWS: ReadonlyMap<string, Preview | null> = new Map();

export const isJpeg = (name: string) => /\.jpe?g$/i.test(name);

export function useFolderDates(
  system: SystemHandle,
  root: string | null,
  files: FsEntry[] | null,
  enabled: boolean,
): FolderDates {
  const [final, setFinal] = useState<{ files: FsEntry[]; groups: DayGroup[] } | null>(null);
  const [progress, setProgress] = useState<{
    files: FsEntry[];
    count: number;
    previews: ReadonlyMap<string, Preview | null>;
  } | null>(null);

  const provisional = useMemo(
    () => groupByDay((files ?? []).map((entry) => ({ entry, date: modifiedDate(entry) }))),
    [files],
  );

  useEffect(() => {
    if (!enabled || !root || !files) return;
    const jpegs = provisional.flatMap((g) => g.items.map((i) => i.entry)).filter((e) => isJpeg(e.name));
    const ctl = new AbortController();
    let cancelled = false;
    let count = 0;
    const previews = new Map<string, Preview | null>();
    void (async () => {
      const dates = new Map<string, Date>();
      await mapLimit(jpegs, READ_CONCURRENCY, async (entry) => {
        const read = await readExif((start, length) =>
          readRange(system.http, root, entry.path, start, length, ctl.signal),
        );
        if (cancelled) return;
        if (read.date) dates.set(entry.path, read.date);
        const thumb = read.thumbnail;
        previews.set(
          entry.path,
          thumb
            ? {
                url: URL.createObjectURL(new Blob([thumb.bytes.slice()], { type: "image/jpeg" })),
                orientation: thumb.orientation,
              }
            : null,
        );
        count += 1;
        setProgress({ files, count, previews: new Map(previews) });
      });
      if (cancelled) return;
      setFinal({
        files,
        groups: groupByDay(files.map((entry) => ({ entry, date: dates.get(entry.path) ?? modifiedDate(entry) }))),
      });
    })();
    return () => {
      cancelled = true;
      ctl.abort();
      for (const preview of previews.values()) if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [enabled, root, files, provisional, system]);

  const total = files ? files.filter((e) => isJpeg(e.name)).length : 0;
  const finished = !!files && final?.files === files;
  const current = progress?.files === files ? progress : null;
  return {
    groups: finished ? final.groups : provisional,
    reading: enabled && !!files && !finished,
    done: current?.count ?? 0,
    total,
    previews: current?.previews ?? NO_PREVIEWS,
  };
}
