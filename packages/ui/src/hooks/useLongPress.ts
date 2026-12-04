import { useCallback, useEffect, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";

export const LONG_PRESS_MS = 500;
export const LONG_PRESS_SLOP_PX = 10;
const CLICK_WINDOW_MS = 350;
const COMPAT_MOUSE = ["mousedown", "mouseup"] as const;

export type LongPressPoint = { clientX: number; clientY: number; target: EventTarget | null };

export type LongPressOptions = {
  /** Return true for a target the press should not count on, such as a window floating over the element. */
  ignore?: (target: EventTarget | null) => boolean;
};

export type LongPressHandlers<T extends Element> = {
  onPointerDown: (e: PointerEvent<T>) => void;
  onPointerMove: (e: PointerEvent<T>) => void;
  onPointerUp: (e: PointerEvent<T>) => void;
  onPointerCancel: (e: PointerEvent<T>) => void;
  onContextMenu: (e: MouseEvent<T>) => void;
};

/**
 * A touch held for 500 ms, moving no more than 10 px, opens what a right-click opens.
 * `open` is the element's right-click handler: it gets the touch point and its target on a long press and
 * the pointer's own on a native `contextmenu`, so one callback serves both. One instance can serve a whole
 * list through the target; `ignore` keeps it off the gaps between the items. Android
 * Chrome sends `contextmenu` for a long press itself and iOS Safari never does; whichever
 * comes first opens the menu and the other is swallowed, so it never opens twice. The click
 * that follows a long press is swallowed on the window before anything else sees it, as is the lift: a
 * menu that has just opened would otherwise take either for a press outside and close. A mouse or pen
 * never starts a press.
 */
export function useLongPress<T extends Element = HTMLElement>(
  open: (point: LongPressPoint) => void,
  options: LongPressOptions = {},
): LongPressHandlers<T> {
  const openRef = useRef(open);
  const ignoreRef = useRef(options.ignore);
  useEffect(() => {
    openRef.current = open;
    ignoreRef.current = options.ignore;
  });

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const origin = useRef<LongPressPoint | null>(null);
  const fired = useRef(false);
  const touching = useRef(false);
  const swallowing = useRef<{ stop: () => void; timer: ReturnType<typeof setTimeout> | null } | null>(null);

  const stopSwallowing = useCallback(() => {
    const active = swallowing.current;
    if (!active) return;
    swallowing.current = null;
    if (active.timer !== null) clearTimeout(active.timer);
    active.stop();
  }, []);

  const swallowLift = useCallback(() => {
    stopSwallowing();
    const eat = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onUp = (e: Event) => {
      eat(e);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      if (swallowing.current) swallowing.current.timer = setTimeout(stopSwallowing, CLICK_WINDOW_MS);
    };
    const onClick = (e: Event) => {
      eat(e);
      stopSwallowing();
    };
    const stop = () => {
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      for (const type of COMPAT_MOUSE) window.removeEventListener(type, eat, true);
      window.removeEventListener("click", onClick, true);
    };
    swallowing.current = { stop, timer: null };
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    for (const type of COMPAT_MOUSE) window.addEventListener(type, eat, true);
    window.addEventListener("click", onClick, true);
  }, [stopSwallowing]);

  const cancel = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    origin.current = null;
  }, []);

  useEffect(
    () => () => {
      cancel();
      stopSwallowing();
    },
    [cancel, stopSwallowing],
  );

  const onPointerDown = useCallback(
    (e: PointerEvent<T>) => {
      cancel();
      stopSwallowing();
      fired.current = false;
      touching.current = e.pointerType === "touch";
      if (!touching.current || ignoreRef.current?.(e.target)) return;
      const point = { clientX: e.clientX, clientY: e.clientY, target: e.target };
      origin.current = point;
      timer.current = setTimeout(() => {
        timer.current = null;
        origin.current = null;
        fired.current = true;
        swallowLift();
        openRef.current(point);
      }, LONG_PRESS_MS);
    },
    [cancel, stopSwallowing, swallowLift],
  );

  const onPointerMove = useCallback(
    (e: PointerEvent<T>) => {
      const start = origin.current;
      if (!start) return;
      if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > LONG_PRESS_SLOP_PX) cancel();
    },
    [cancel],
  );

  const onContextMenu = useCallback(
    (e: MouseEvent<T>) => {
      if (ignoreRef.current?.(e.target)) return;
      e.preventDefault();
      cancel();
      if (fired.current) {
        e.stopPropagation();
        return;
      }
      if (touching.current) swallowLift();
      openRef.current({ clientX: e.clientX, clientY: e.clientY, target: e.target });
    },
    [cancel, swallowLift],
  );

  return { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerCancel: cancel, onContextMenu };
}
