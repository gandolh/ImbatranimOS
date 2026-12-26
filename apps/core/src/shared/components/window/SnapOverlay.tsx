import { type SnapRegion, computeSnapGeometry, TOPBAR_HEIGHT, useWindowStore } from "../../store/windowStore";
import { cn } from "@imbatranim/ui";

type SnapOverlayProps = {
  region: SnapRegion;
};

/**
 * Translucent preview that shows where the window will snap.
 * Rendered at the document level (fixed), z-index below active window chrome.
 */
export function SnapOverlay({ region }: SnapOverlayProps) {
  const split = useWindowStore((s) => s.snapSplits[s.activeWorkspace]);
  const { position, size } = computeSnapGeometry(region, split);

  return (
    <div
      style={{
        position: "fixed",
        left: position.x,
        top: position.y,
        width: size.width,
        height: size.height,
        zIndex: 9998,
        pointerEvents: "none",
      }}
      className={cn("border-primary border-2", "bg-primary/10")}
    />
  );
}

export { TOPBAR_HEIGHT };
