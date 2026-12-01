import { useCallback, useEffect, useRef, useState } from "react";
import { PREVIEW_PANE_DEFAULT_WIDTH, PREVIEW_PANE_MAX_WIDTH, PREVIEW_PANE_MIN_WIDTH } from "../store/previewPaneStore";

const NUDGE_PX = 16;
const COARSE_PX = 64;

export const PREVIEW_PANE_COLLAPSE_WIDTH = 640;

type PreviewPaneControls = {
  open: boolean;
  width: number;
  setWidth: (width: number) => void;
};

export function usePaneResize(previewPane: PreviewPaneControls) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);
  const [resizing, setResizing] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setContainerWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const previewPaneVisible =
    previewPane.open && (containerWidth === null || containerWidth >= PREVIEW_PANE_COLLAPSE_WIDTH);

  const handlePaneResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = previewPane.width;
      setResizing(true);

      function onMove(moveEvent: MouseEvent) {
        const delta = startX - moveEvent.clientX;
        previewPane.setWidth(startWidth + delta);
      }
      function onUp() {
        setResizing(false);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      }
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [previewPane],
  );

  const handlePaneResizeKey = useCallback(
    (e: React.KeyboardEvent) => {
      const coarse = e.shiftKey;
      const stepPx = coarse ? COARSE_PX : NUDGE_PX;
      switch (e.key) {
        case "ArrowLeft":
          previewPane.setWidth(previewPane.width + stepPx);
          break;
        case "ArrowRight":
          previewPane.setWidth(previewPane.width - stepPx);
          break;
        case "Home":
          previewPane.setWidth(PREVIEW_PANE_DEFAULT_WIDTH);
          break;
        case "End":
          previewPane.setWidth(PREVIEW_PANE_MAX_WIDTH);
          break;
        default:
          return;
      }
      e.preventDefault();
      e.stopPropagation();
    },
    [previewPane],
  );

  const handlePaneResizeReset = useCallback(() => previewPane.setWidth(PREVIEW_PANE_DEFAULT_WIDTH), [previewPane]);

  return {
    containerRef,
    resizing,
    previewPaneVisible,
    handlePaneResizeStart,
    handlePaneResizeKey,
    handlePaneResizeReset,
    paneMin: PREVIEW_PANE_MIN_WIDTH,
    paneMax: PREVIEW_PANE_MAX_WIDTH,
  };
}
