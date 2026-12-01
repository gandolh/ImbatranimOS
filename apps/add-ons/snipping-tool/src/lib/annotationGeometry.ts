import type { Annotation } from "../types";

export function normalizeRect(a: Annotation): Annotation {
  if (a.type === "rect" || a.type === "pixelate" || a.type === "blackout") {
    return {
      ...a,
      x: Math.min(a.x, a.x + a.w),
      y: Math.min(a.y, a.y + a.h),
      w: Math.abs(a.w),
      h: Math.abs(a.h),
    };
  }
  return a;
}

export function pixelateBlockSize(ratio: number): number {
  return Math.max(14, Math.round(16 * ratio));
}

export function isWorthKeeping(a: Annotation): boolean {
  switch (a.type) {
    case "rect":
    case "pixelate":
    case "blackout":
      return Math.abs(a.w) > 3 && Math.abs(a.h) > 3;
    case "arrow":
      return Math.hypot(a.x2 - a.x1, a.y2 - a.y1) > 4;
    case "freehand":
      return a.points.length > 1;
    case "text":
      return a.text.trim().length > 0;
  }
}
