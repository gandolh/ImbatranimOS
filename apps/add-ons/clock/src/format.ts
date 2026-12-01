export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatClockDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}

export function formatStopwatch(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalCentis = Math.floor(clamped / 10);
  const centis = totalCentis % 100;
  const totalSeconds = Math.floor(totalCentis / 100);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${pad2(m)}:${pad2(s)}.${pad2(centis)}`;
}

export function currentHHmm(now: Date): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function cachedFormatter(
  cache: Map<string, Intl.DateTimeFormat>,
  timeZone: string,
  make: () => Intl.DateTimeFormat,
): Intl.DateTimeFormat {
  let fmt = cache.get(timeZone);
  if (!fmt) {
    fmt = make();
    cache.set(timeZone, fmt);
  }
  return fmt;
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

export function formatTimeInZone(date: Date, timeZone: string): string {
  return cachedFormatter(
    timeFormatters,
    timeZone,
    () =>
      new Intl.DateTimeFormat(undefined, {
        timeZone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }),
  ).format(date);
}

export function formatDateInZone(date: Date, timeZone: string): string {
  return cachedFormatter(
    dateFormatters,
    timeZone,
    () =>
      new Intl.DateTimeFormat(undefined, {
        timeZone,
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
  ).format(date);
}

export function formatUtcOffset(date: Date, timeZone: string): string {
  const parts = cachedFormatter(
    offsetFormatters,
    timeZone,
    () => new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" }),
  ).formatToParts(date);
  return parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
}
