export type Rect = { x: number; y: number; width: number; height: number };

export type LossyKind = "canvas" | "video" | "crossOriginImage" | "scrolled";

export type LossyElement = { kind: LossyKind; rect: Rect };

const LABELS: Record<LossyKind, [singular: string, plural: string]> = {
  canvas: ["1 canvas element", "canvas elements"],
  video: ["1 video", "videos"],
  crossOriginImage: ["1 cross-origin image", "cross-origin images"],
  scrolled: ["1 scrolled area", "scrolled areas"],
};

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function isVisible(rect: Rect): boolean {
  return rect.width >= 4 && rect.height >= 4;
}

export function summarize(
  elements: readonly LossyElement[],
  region: Rect,
): { total: number; byKind: Partial<Record<LossyKind, number>> } {
  const byKind: Partial<Record<LossyKind, number>> = {};
  let total = 0;
  for (const element of elements) {
    if (!isVisible(element.rect) || !rectsOverlap(element.rect, region)) continue;
    byKind[element.kind] = (byKind[element.kind] ?? 0) + 1;
    total++;
  }
  return { total, byKind };
}

export function describeLossy(summary: { total: number; byKind: Partial<Record<LossyKind, number>> }): string | null {
  if (summary.total === 0) return null;
  const parts = Object.entries(summary.byKind).map(([kind, count]) => {
    const [singular, plural] = LABELS[kind as LossyKind];
    return count === 1 ? singular : `${count} ${plural}`;
  });
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  const scrollNote = summary.byKind.scrolled
    ? " A scrolled area is re-rendered from its top, so rows below the fold may appear in place of what is on screen."
    : "";
  return `This region contained ${list}. Their content may not appear in the image — a DOM capture re-renders the markup rather than reading the screen.${scrollNote}`;
}

function isCrossOrigin(src: string): boolean {
  if (src === "" || src.startsWith("data:") || src.startsWith("blob:")) return false;
  try {
    return new URL(src, window.location.href).origin !== window.location.origin;
  } catch {
    return false;
  }
}

export function scanLossyElements(root: ParentNode = document): LossyElement[] {
  const out: LossyElement[] = [];
  for (const node of root.querySelectorAll<HTMLElement>("canvas, video, img")) {
    if (node.closest("[data-snip-overlay]")) continue;
    const box = node.getBoundingClientRect();
    const rect = { x: box.x, y: box.y, width: box.width, height: box.height };
    if (node.tagName === "CANVAS") out.push({ kind: "canvas", rect });
    else if (node.tagName === "VIDEO") out.push({ kind: "video", rect });
    else if (isCrossOrigin((node as HTMLImageElement).currentSrc || (node as HTMLImageElement).src)) {
      out.push({ kind: "crossOriginImage", rect });
    }
  }
  for (const node of root.querySelectorAll<HTMLElement>("*")) {
    if (node === document.documentElement || node === document.body) continue;
    if (node.closest("[data-snip-overlay]")) continue;
    if (node.scrollTop > 0 || node.scrollLeft > 0) {
      const box = node.getBoundingClientRect();
      out.push({
        kind: "scrolled",
        rect: { x: box.x, y: box.y, width: box.width, height: box.height },
      });
    }
  }
  return out;
}
