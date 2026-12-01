export type Offset = { x: number; y: number };

export const NO_PAN: Offset = { x: 0, y: 0 };

export function clampPan(offset: Offset, content: Size, viewport: Size): Offset {
  return {
    x: clampAxis(offset.x, content.width, viewport.width),
    y: clampAxis(offset.y, content.height, viewport.height),
  };
}

export type Size = { width: number; height: number };

function clampAxis(value: number, content: number, viewport: number): number {
  // Degenerate inputs happen for real — before first layout, and while a window
  // is dragged to nothing. NaN would propagate into a CSS transform, which the
  // browser drops silently, leaving the image stuck at its last offset.
  if (!Number.isFinite(value)) return 0;
  if (!Number.isFinite(content) || !Number.isFinite(viewport)) return 0;
  if (content <= viewport) return 0;

  const slack = (content - viewport) / 2;
  return Math.min(slack, Math.max(-slack, value));
}

export function canPan(content: Size, viewport: Size): boolean {
  if (![content.width, content.height, viewport.width, viewport.height].every(Number.isFinite)) {
    return false;
  }
  return content.width > viewport.width || content.height > viewport.height;
}

export function renderedSize(natural: Size | null, scale: number, rotation: number): Size {
  if (!natural || !Number.isFinite(scale) || scale <= 0) return { width: 0, height: 0 };
  const quarterTurn = Math.abs(rotation % 180) === 90;
  const w = quarterTurn ? natural.height : natural.width;
  const h = quarterTurn ? natural.width : natural.height;
  return { width: w * scale, height: h * scale };
}
