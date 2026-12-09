export const MIN_W = 120;
export const MIN_H = 120;
export const MAX_W = 1200;
export const MAX_H = 1200;

const KEEP_VISIBLE_X = MIN_W;

const HEADER_H = 28;

export type NoteBox = { x: number; y: number; w: number; h: number };

export type Bounds = { width: number; height: number };

export function clampNote(box: NoteBox, bounds: Bounds): NoteBox {
  const w = Math.min(MAX_W, Math.max(MIN_W, Math.round(box.w)));
  const h = Math.min(MAX_H, Math.max(MIN_H, Math.round(box.h)));
  return {
    w,
    h,
    x: Math.round(Math.max(0, Math.min(bounds.width - KEEP_VISIBLE_X, box.x))),
    y: Math.round(Math.max(0, Math.min(bounds.height - HEADER_H, box.y))),
  };
}

/** The box a stored note is drawn with: whole inside the desktop it is shown on. The stored place is not changed. */
export function fitToDesktop(box: NoteBox, bounds: Bounds): NoteBox {
  const w = Math.min(box.w, bounds.width);
  const h = Math.min(box.h, bounds.height);
  return {
    w,
    h,
    x: Math.max(0, Math.min(bounds.width - w, box.x)),
    y: Math.max(0, Math.min(bounds.height - h, box.y)),
  };
}
