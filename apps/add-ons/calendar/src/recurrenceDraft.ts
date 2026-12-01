import type { Frequency, RecurrenceRule } from "./types";

export type RecurrenceDraft = {
  freq: Frequency | "none";
  interval: string;
  byWeekday: number[];
  endMode: "never" | "until" | "count";
  until: string;
  count: string;
};

export const EMPTY_RECURRENCE: RecurrenceDraft = {
  freq: "none",
  interval: "1",
  byWeekday: [],
  endMode: "never",
  until: "",
  count: "10",
};

export function draftFromRule(rule: RecurrenceRule | null): RecurrenceDraft {
  if (!rule) return EMPTY_RECURRENCE;
  return {
    freq: rule.freq,
    interval: String(rule.interval),
    byWeekday: rule.byWeekday ?? [],
    endMode: rule.count !== undefined ? "count" : rule.until ? "until" : "never",
    until: rule.until ?? "",
    count: rule.count !== undefined ? String(rule.count) : "10",
  };
}

export function ruleFromDraft(draft: RecurrenceDraft): RecurrenceRule | null {
  if (draft.freq === "none") return null;
  const interval = Number(draft.interval);
  const rule: RecurrenceRule = {
    freq: draft.freq,
    interval: Number.isFinite(interval) && interval >= 1 ? Math.trunc(interval) : 1,
  };
  if (draft.freq === "weekly" && draft.byWeekday.length > 0) {
    rule.byWeekday = [...draft.byWeekday].sort((a, b) => a - b);
  }
  if (draft.endMode === "until" && draft.until) rule.until = draft.until;
  if (draft.endMode === "count") {
    const count = Number(draft.count);
    if (Number.isFinite(count) && count >= 1) rule.count = Math.trunc(count);
  }
  return rule;
}
