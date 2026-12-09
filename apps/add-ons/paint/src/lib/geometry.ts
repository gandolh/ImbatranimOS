export type Rect = { x: number; y: number; width: number; height: number };

export const MAX_DIMENSION = 4096;

export function dragRect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  canvasWidth: number,
  canvasHeight: number,
): Rect {
  const x1 = Math.max(0, Math.min(ax, bx));
  const y1 = Math.max(0, Math.min(ay, by));
  const x2 = Math.min(canvasWidth, Math.max(ax, bx));
  const y2 = Math.min(canvasHeight, Math.max(ay, by));
  return {
    x: Math.round(x1),
    y: Math.round(y1),
    width: Math.max(0, Math.round(x2 - x1)),
    height: Math.max(0, Math.round(y2 - y1)),
  };
}

export function isCroppable(rect: Rect | null): rect is Rect {
  return rect !== null && rect.width >= 1 && rect.height >= 1;
}

export function canvasPoint(
  clientX: number,
  clientY: number,
  bounds: { left: number; top: number; width: number; height: number },
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number } {
  const x = ((clientX - bounds.left) / bounds.width) * canvasWidth;
  const y = ((clientY - bounds.top) / bounds.height) * canvasHeight;
  return {
    x: Math.max(0, Math.min(canvasWidth - 1, Math.floor(x))),
    y: Math.max(0, Math.min(canvasHeight - 1, Math.floor(y))),
  };
}

export function parseCanvasSize(widthText: string, heightText: string): { width: number; height: number } | null {
  const width = Number(widthText);
  const height = Number(heightText);
  if (!Number.isInteger(width) || !Number.isInteger(height)) return null;
  if (width < 1 || height < 1) return null;
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) return null;
  return { width, height };
}

/**
 * The zoom at which a canvas fits its window: never above 100%, rounded down to a whole percent so it fits, and
 * 100% where the window has no size yet.
 */
export function fitZoom(canvasWidth: number, canvasHeight: number, availWidth: number, availHeight: number): number {
  if (availWidth <= 0 || availHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) return 1;
  const fit = Math.min(1, availWidth / canvasWidth, availHeight / canvasHeight);
  return Math.max(0.05, Math.floor(fit * 100) / 100);
}
