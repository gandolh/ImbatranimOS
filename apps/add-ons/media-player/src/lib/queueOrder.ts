export type RepeatMode = "off" | "one" | "all";

export type AdvanceReason = "ended" | "manual";

export const REPEAT_MODES: RepeatMode[] = ["off", "all", "one"];

export function nextRepeatMode(mode: RepeatMode): RepeatMode {
  return REPEAT_MODES[(REPEAT_MODES.indexOf(mode) + 1) % REPEAT_MODES.length];
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffledOrder(paths: string[], seed: number): string[] {
  const rest = [...paths];
  const random = seeded(seed);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return rest;
}

export function advance(
  order: string[],
  current: string | null,
  direction: 1 | -1,
  repeat: RepeatMode,
  reason: AdvanceReason = "manual",
): string | null {
  if (order.length === 0) return null;
  if (repeat === "one" && reason === "ended") return current;
  const at = current === null ? -1 : order.indexOf(current);
  if (at === -1) return direction === 1 ? order[0] : order[order.length - 1];
  const next = at + direction;
  if (next >= 0 && next < order.length) return order[next];
  if (repeat === "all" || repeat === "one") return direction === 1 ? order[0] : order[order.length - 1];
  return null;
}

export function canAdvance(order: string[], current: string | null, direction: 1 | -1, repeat: RepeatMode): boolean {
  return advance(order, current, direction, repeat, "manual") !== null;
}
