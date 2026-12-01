export type NetTotals = { rxBytes: number; txBytes: number };

const EXCLUDED_PREFIXES = ["lo", "ifb", "docker", "br-", "veth", "virbr", "tun", "tap"];

function isCounted(name: string): boolean {
  return !EXCLUDED_PREFIXES.some((p) => name === p || name.startsWith(p));
}

export function parseNetDev(raw: string): NetTotals {
  let rxBytes = 0;
  let txBytes = 0;

  for (const line of raw.split("\n")) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const name = line.slice(0, colon).trim();
    if (!name || !isCounted(name)) continue;

    const fields = line
      .slice(colon + 1)
      .trim()
      .split(/\s+/);
    const rx = Number(fields[0]);
    const tx = Number(fields[8]);
    if (Number.isFinite(rx)) rxBytes += rx;
    if (Number.isFinite(tx)) txBytes += tx;
  }

  return { rxBytes, txBytes };
}

export function bytesPerSecond(previousBytes: number, currentBytes: number, elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  const delta = currentBytes - previousBytes;
  if (!Number.isFinite(delta) || delta < 0) return 0;
  return Math.round((delta / elapsedMs) * 1000);
}

export type SwapStats = {
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  percent: number;
};

export function toSwapStats(totalBytes: number, freeBytes: number): SwapStats {
  const total = Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : 0;
  const free = Number.isFinite(freeBytes) && freeBytes > 0 ? Math.min(freeBytes, total) : 0;
  const used = Math.max(total - free, 0);
  const percent = total === 0 ? 0 : Math.round((used / total) * 1000) / 10;
  return { totalBytes: total, usedBytes: used, freeBytes: free, percent };
}
