import type { RefObject } from "react";
import { useShallow } from "zustand/shallow";
import { BottomSheet, cn } from "@imbatranim/ui";
import { topVisibleWindowId, useWindowStore } from "../../store/windowStore";
import { APP_REGISTRY } from "../../../manifest";
import { focusIntoWindowSoon } from "../window/focusIntoWindow";
import { progressWords } from "./taskWords";

type WindowsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The box the sheet rises in: the screen above the taskbar. */
  layer: RefObject<HTMLElement | null>;
};

const SEP = "␟";

/** The open windows of the active workspace, the most recently focused first. */
function useOpenWindows() {
  const activeWorkspace = useWindowStore((s) => s.activeWorkspace);
  const keys = useWindowStore(
    useShallow((s) =>
      s.windows
        .filter((w) => w.workspaceId === activeWorkspace)
        .sort((a, b) => b.zIndex - a.zIndex)
        .map(
          (w) =>
            `${w.id}${SEP}${w.appId}${SEP}${w.isVisible ? 1 : 0}${SEP}${w.progress?.state ?? ""}${SEP}${w.progress?.value ?? ""}${SEP}${w.title}`,
        ),
    ),
  );
  return keys.map((k) => {
    const [id, appId, isVisible, state, value, ...title] = k.split(SEP);
    return {
      id: id ?? "",
      appId: appId ?? "",
      isVisible: isVisible === "1",
      progress: state ? { state, value: value ? Number(value) : undefined } : null,
      title: title.join(SEP),
    };
  });
}

/** The windows button's list on a phone: a bottom sheet with a row for each open window. */
export function WindowsSheet({ open, onOpenChange, layer }: WindowsSheetProps) {
  const windows = useOpenWindows();
  const focusedId = useWindowStore(() => topVisibleWindowId());
  const showWindow = useWindowStore((s) => s.showWindow);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const closeWindow = useWindowStore((s) => s.closeWindow);

  function pick(id: string) {
    showWindow(id);
    focusWindow(id);
    onOpenChange(false);
    focusIntoWindowSoon(id);
  }

  // A window that asks before it closes puts its question in the window; the sheet's backdrop would sit over it.
  function close(id: string) {
    closeWindow(id);
    if (useWindowStore.getState().pendingCloses.has(id)) onOpenChange(false);
  }

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Windows" container={layer}>
      {windows.length === 0 ? (
        <p className="text-on-surface-variant text-body py-6 text-center">No windows are open.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {windows.map((win) => {
            const Icon = APP_REGISTRY.find((a) => a.id === win.appId)?.icon;
            const status = !win.isVisible ? "minimised" : null;
            const words = progressWords(win.progress);
            const note = [status, words].filter(Boolean).join(", ");
            return (
              <li key={win.id} data-window-row={win.id} className="flex items-stretch gap-1">
                <button
                  type="button"
                  onClick={() => pick(win.id)}
                  aria-current={win.id === focusedId ? "true" : undefined}
                  className={cn(
                    "rounded-control focus-visible:ring-primary flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset",
                    win.id === focusedId ? "bg-surface-container-high" : "hover:bg-surface-container",
                  )}
                >
                  {Icon && (
                    <Icon
                      size={20}
                      strokeWidth={1.75}
                      className={cn("text-primary shrink-0", !win.isVisible && "opacity-60")}
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={cn("text-body block truncate", !win.isVisible && "text-on-surface-variant")}>
                      {win.title}
                    </span>
                    {note && <span className="text-on-surface-variant text-label block truncate">{note}</span>}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => close(win.id)}
                  aria-label={`Close ${win.title}`}
                  className="text-on-surface-variant hover:bg-surface-container-high rounded-control focus-visible:ring-primary text-index flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center self-center outline-none focus-visible:ring-2 focus-visible:ring-inset"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </BottomSheet>
  );
}
