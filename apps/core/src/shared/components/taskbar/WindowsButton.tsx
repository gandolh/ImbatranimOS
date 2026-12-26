import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useShallow } from "zustand/shallow";
import { cn } from "@imbatranim/ui";
import { focusedTaskId, useWindowStore } from "../../store/windowStore";
import { taskWindows } from "../../store/windowDialogs";
import { lazyPart } from "../lazyPart";

const WindowsSheet = lazyPart("Windows", () => import("./WindowsSheet").then((m) => m.WindowsSheet));

/**
 * On a phone the task strip gives way to this button: the number of open windows of the active workspace, minimised
 * ones counted, and a sheet that lists them. A window asking for attention puts the strip's marker on the button.
 */
export function WindowsButton() {
  const [open, setOpen] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const activeWorkspace = useWindowStore((s) => s.activeWorkspace);
  const focusedId = useWindowStore(() => focusedTaskId());
  const { count, attention } = useWindowStore(
    useShallow((s) => {
      const here = taskWindows(s.windows).filter((w) => w.workspaceId === activeWorkspace);
      return { count: here.length, attention: here.some((w) => w.attention && w.id !== focusedId) };
    }),
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Windows, ${count} open${attention ? ", one wants attention" : ""}`}
        data-windows-button=""
        data-attention={attention ? "" : undefined}
        className={cn(
          "rounded-control focus-visible:ring-primary flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset max-[380px]:w-[44px]",
          attention
            ? "bg-primary-container text-on-primary-container motion-safe:animate-[task-attention_700ms_ease-in-out_2]"
            : "text-on-surface hover:bg-surface-container-high",
        )}
      >
        <span className="rounded-control text-label flex h-[24px] min-w-[24px] items-center justify-center border-2 border-current px-1 leading-none font-semibold tabular-nums">
          {count}
        </span>
      </button>
      {createPortal(
        <div
          ref={layer}
          data-windows-layer=""
          className="z-start pointer-events-none fixed inset-x-0 top-0 bottom-(--k-dialog-inset) **:pointer-events-auto"
        />,
        document.body,
      )}
      <WindowsSheet open={open} onOpenChange={setOpen} layer={layer} />
    </>
  );
}
