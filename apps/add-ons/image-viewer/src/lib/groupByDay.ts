import type { FsEntry } from "../api/types";

export type DatedEntry = { entry: FsEntry; date: Date };

export type DayGroup = {
  key: string;
  day: Date;
  items: DatedEntry[];
};

export function dayKey(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function modifiedDate(entry: FsEntry): Date {
  const t = Date.parse(entry.modifiedAt);
  return new Date(Number.isNaN(t) ? 0 : t);
}

export function groupByDay(items: readonly DatedEntry[]): DayGroup[] {
  const sorted = [...items].sort(
    (a, b) => b.date.getTime() - a.date.getTime() || a.entry.name.localeCompare(b.entry.name),
  );
  const groups: DayGroup[] = [];
  for (const item of sorted) {
    const key = dayKey(item.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else {
      groups.push({
        key,
        day: new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate()),
        items: [item],
      });
    }
  }
  return groups;
}
