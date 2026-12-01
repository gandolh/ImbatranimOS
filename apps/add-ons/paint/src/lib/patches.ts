import type { Rect } from "./geometry";
import type { UndoStack } from "./undoStack";

export type Pixels = { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray };

export type Patch<P extends Pixels = Pixels> = { rect: Rect; canvasWidth: number; canvasHeight: number; pixels: P };

export type Crop<P extends Pixels> = (pixels: P, rect: Rect) => P;

export function changedRect(a: Pixels, b: Pixels): Rect | null {
  const w = a.width;
  const h = a.height;
  const x = new Uint32Array(a.data.buffer, a.data.byteOffset, w * h);
  const y = new Uint32Array(b.data.buffer, b.data.byteOffset, w * h);
  const rowDiffers = (row: number) => {
    for (let i = row * w, end = i + w; i < end; i++) if (x[i] !== y[i]) return true;
    return false;
  };
  let top = 0;
  while (top < h && !rowDiffers(top)) top++;
  if (top === h) return null;
  let bottom = h - 1;
  while (bottom > top && !rowDiffers(bottom)) bottom--;
  let left = w;
  let right = -1;
  for (let row = top; row <= bottom; row++) {
    const base = row * w;
    for (let col = 0; col < left; col++) {
      if (x[base + col] !== y[base + col]) {
        left = col;
        break;
      }
    }
    for (let col = w - 1; col > right; col--) {
      if (x[base + col] !== y[base + col]) {
        right = col;
        break;
      }
    }
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

export function patchFor<P extends Pixels>(before: P, after: P, crop: Crop<P>): Patch<P> | null {
  if (before.width !== after.width || before.height !== after.height) return whole(before);
  const rect = changedRect(before, after);
  if (!rect) return null;
  return { rect, canvasWidth: before.width, canvasHeight: before.height, pixels: crop(before, rect) };
}

export function patchWithin<P extends Pixels>(before: P, rect: Rect, crop: Crop<P>): Patch<P> | null {
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const right = Math.min(before.width, Math.ceil(rect.x + rect.width));
  const bottom = Math.min(before.height, Math.ceil(rect.y + rect.height));
  if (right <= x || bottom <= y) return null;
  const clipped = { x, y, width: right - x, height: bottom - y };
  return { rect: clipped, canvasWidth: before.width, canvasHeight: before.height, pixels: crop(before, clipped) };
}

export function whole<P extends Pixels>(pixels: P): Patch<P> {
  return {
    rect: { x: 0, y: 0, width: pixels.width, height: pixels.height },
    canvasWidth: pixels.width,
    canvasHeight: pixels.height,
    pixels,
  };
}

export function presentFor<P extends Pixels>(
  step: Patch<P>,
  canvas: { width: number; height: number },
  read: (rect: Rect) => P,
): Patch<P> {
  if (step.canvasWidth !== canvas.width || step.canvasHeight !== canvas.height) {
    return whole(read({ x: 0, y: 0, width: canvas.width, height: canvas.height }));
  }
  return { ...step, pixels: read(step.rect) };
}

export function withinBytes<P extends Pixels>(stack: UndoStack<Patch<P>>, maxBytes: number): UndoStack<Patch<P>> {
  const size = (steps: Patch<P>[]) => steps.reduce((n, s) => n + s.pixels.data.length, 0);
  let past = stack.past;
  const future = size(stack.future);
  while (past.length > 1 && size(past) + future > maxBytes) past = past.slice(1);
  return past === stack.past ? stack : { ...stack, past };
}
