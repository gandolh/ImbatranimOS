import { useCallback, useRef, useState } from "react";

export type DragDelta = { dx: number; dy: number };

type Options = {
  onMove: (delta: DragDelta) => void;
  onCommit: (delta: DragDelta) => void;
};

export function usePointerDrag({ onMove, onCommit }: Options) {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const latest = useRef<DragDelta>({ dx: 0, dy: 0 });
  const [dragging, setDragging] = useState(false);

  const onPointerDown = useCallback((event: React.PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    origin.current = { x: event.clientX, y: event.clientY };
    latest.current = { dx: 0, dy: 0 };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const onPointerMove = useCallback(
    (event: React.PointerEvent) => {
      if (origin.current === null) return;
      const delta = {
        dx: event.clientX - origin.current.x,
        dy: event.clientY - origin.current.y,
      };
      latest.current = delta;
      onMove(delta);
    },
    [onMove],
  );

  const end = useCallback(
    (event: React.PointerEvent) => {
      if (origin.current === null) return;
      origin.current = null;
      setDragging(false);
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      onCommit(latest.current);
    },
    [onCommit],
  );

  return {
    dragging,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onPointerCancel: end,
      style: { touchAction: "none" as const },
    },
  };
}
