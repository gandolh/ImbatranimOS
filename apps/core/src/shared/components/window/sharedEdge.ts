import { linuxWindowChrome } from "../../../modules/linux-windows/kind";
import { useLinuxWindowsStore } from "../../../modules/linux-windows/linuxWindowsStore";
import { HALVES, linesAt, moveLines } from "../../store/snapSplit";
import { appMinSize, desktopSize, titleBarHeight, useWindowStore, type WindowInstance } from "../../store/windowStore";

/** The smallest a window gets: the app's own minimum, and for a Linux app our frame around it. */
export function smallestSize({ id, appId }: Pick<WindowInstance, "id" | "appId">): { width: number; height: number } {
  const linux = useLinuxWindowsStore.getState().byWindow[id];
  if (!linux) return appMinSize(appId);
  const chrome = linuxWindowChrome(linux.decorations === "server", titleBarHeight());
  return {
    width: Math.max(120, linux.min.width + chrome.width),
    height: Math.max(80, linux.min.height + chrome.height),
  };
}

export type SharedEdgeDrag = {
  move: (pointer: { x: number; y: number }) => void;
  /** Ends it where the pointer was last. */
  end: () => void;
};

/**
 * A drag of a snapped window's `edges` (`e`, `se`), from `start`: it moves the lines they lie on, and with them every
 * window snapped there, at most once a frame. Null when they lie on none.
 */
export function dragSharedEdge(
  windowId: string,
  edges: string,
  start: { x: number; y: number },
): SharedEdgeDrag | null {
  const { windows, snapSplits } = useWindowStore.getState();
  const win = windows.find((w) => w.id === windowId);
  const lines = linesAt(win?.snapState, edges);
  if (!win || lines.length === 0) return null;
  const { workspaceId } = win;
  const from = snapSplits[workspaceId] ?? HALVES;
  let at = start;
  let frame = 0;

  const layOut = () => {
    frame = 0;
    const store = useWindowStore.getState();
    const beside = store.windows.flatMap((w) =>
      w.snapState && w.isVisible && w.workspaceId === workspaceId
        ? [{ region: w.snapState, min: smallestSize(w) }]
        : [],
    );
    const by = { x: at.x - start.x, y: at.y - start.y };
    store.setSnapSplit(workspaceId, moveLines(from, lines, by, beside, desktopSize()));
  };
  return {
    move: (pointer) => {
      at = pointer;
      frame ||= requestAnimationFrame(layOut);
    },
    end: () => {
      if (!frame) return;
      cancelAnimationFrame(frame);
      layOut();
    },
  };
}

/** Put the lines that a snapped window's `edges` lie on back in the middle. */
export function centreSharedEdge(windowId: string, edges: string): void {
  const { windows, snapSplits, setSnapSplit } = useWindowStore.getState();
  const win = windows.find((w) => w.id === windowId);
  const lines = linesAt(win?.snapState, edges);
  if (!win || lines.length === 0) return;
  const split = { ...(snapSplits[win.workspaceId] ?? HALVES) };
  for (const line of lines) split[line] = HALVES[line];
  setSnapSplit(win.workspaceId, split);
}
