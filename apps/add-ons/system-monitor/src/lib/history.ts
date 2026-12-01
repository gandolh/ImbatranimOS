export const HISTORY_LENGTH = 120;

export function pushSample(history: number[], value: number, limit = HISTORY_LENGTH): number[] {
  const safe = Number.isFinite(value) ? value : 0;
  const next = history.length >= limit ? history.slice(history.length - limit + 1) : history.slice();
  next.push(safe);
  return next;
}

export function sparklinePoints(history: number[], width: number, height: number): string {
  if (history.length < 2 || width <= 0 || height <= 0) return "";
  const stepX = width / (history.length - 1);
  return history
    .map((value, i) => {
      const clamped = Math.max(0, Math.min(100, value));
      const x = i * stepX;
      const y = height - (clamped / 100) * height;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

export function formatRate(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec < 0) return "—";
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} B/s`;
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
}

export function matchesFilter(process: { name: string; pid: number }, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (process.name.toLowerCase().includes(q)) return true;
  return /^\d+$/.test(q) && String(process.pid).startsWith(q);
}
