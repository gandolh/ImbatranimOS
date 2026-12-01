export type Anchor = { line: number; top: number };

export function normalizeAnchors(anchors: Anchor[]): Anchor[] {
  const sorted = [...anchors].sort((a, b) => a.line - b.line || a.top - b.top);
  const out: Anchor[] = [];
  for (const anchor of sorted) {
    const last = out[out.length - 1];
    if (last && last.line === anchor.line) continue;
    if (last && anchor.top < last.top) continue;
    out.push(anchor);
  }
  return out;
}

export function topForLine(anchors: Anchor[], line: number): number {
  if (anchors.length === 0) return 0;
  if (line <= anchors[0].line) return anchors[0].top;
  const last = anchors[anchors.length - 1];
  if (line >= last.line) return last.top;
  for (let i = 1; i < anchors.length; i++) {
    const b = anchors[i];
    if (b.line < line) continue;
    const a = anchors[i - 1];
    const span = b.line - a.line;
    if (span <= 0) return a.top;
    return a.top + ((line - a.line) / span) * (b.top - a.top);
  }
  return last.top;
}

export function lineForTop(anchors: Anchor[], top: number): number {
  if (anchors.length === 0) return 1;
  if (top <= anchors[0].top) return anchors[0].line;
  const last = anchors[anchors.length - 1];
  if (top >= last.top) return last.line;
  for (let i = 1; i < anchors.length; i++) {
    const b = anchors[i];
    if (b.top < top) continue;
    const a = anchors[i - 1];
    const span = b.top - a.top;
    if (span <= 0) return a.line;
    return a.line + ((top - a.top) / span) * (b.line - a.line);
  }
  return last.line;
}

export function mapScroll(
  from: { anchors: Anchor[]; scrollTop: number },
  to: { anchors: Anchor[]; scrollHeight: number; clientHeight: number },
): number {
  const line = lineForTop(from.anchors, from.scrollTop);
  const target = topForLine(to.anchors, line);
  return Math.max(0, Math.min(target, Math.max(0, to.scrollHeight - to.clientHeight)));
}

export function anchorsFromLineTops(lineTops: number[]): Anchor[] {
  return lineTops.map((top, index) => ({ line: index + 1, top }));
}
