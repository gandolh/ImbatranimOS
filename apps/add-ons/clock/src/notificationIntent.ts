export type ClockNotificationIntent = { action: "snooze"; alarmId: number };

export function normaliseClockIntent(raw: unknown): ClockNotificationIntent | null {
  if (raw === null || typeof raw !== "object") return null;
  const it = raw as Record<string, unknown>;
  if (it.action !== "snooze") return null;
  if (typeof it.alarmId !== "number" || !Number.isFinite(it.alarmId)) return null;
  return { action: "snooze", alarmId: it.alarmId };
}
