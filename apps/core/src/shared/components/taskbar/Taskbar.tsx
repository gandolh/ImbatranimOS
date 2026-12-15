import { useCallback, useEffect, useLayoutEffect, useState, useRef } from "react";
import { useShallow } from "zustand/shallow";
import { Search } from "lucide-react";
import { cn, useLongPress, useTouchOnly } from "@imbatranim/ui";
import { topVisibleWindowId, useWindowStore, type WorkspaceId } from "../../store/windowStore";
import { usePaletteStore } from "../../store/paletteStore";
import { APP_REGISTRY } from "../../../manifest";
import { openApp } from "../../intents/openApp";
import { Logo } from "../brand/Logo";
import { Tray } from "./Tray";
import { WorkspacePips } from "./WorkspacePips";
import { TaskbarContextMenu } from "./TaskbarContextMenu";
import { launchLinuxApp, linuxLauncherActions } from "../../../modules/linux-windows/launchers";
import { focusIntoWindowSoon } from "../window/focusIntoWindow";
import { lazyPart } from "../lazyPart";
import { useKeyboardUp } from "../../lib/keyboardUp";
import { cutEnds, scrollToShow } from "./taskStrip";
import { progressWords } from "./taskWords";
import { WindowsButton } from "./WindowsButton";
import { PHONE } from "../../../lib/phone";
import { useMedia } from "../../lib/useMedia";

const StartMenu = lazyPart("Start", () => import("./StartMenu").then((m) => m.StartMenu));

const SEP = "␟";

function taskOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>("[data-task-id]") : null;
}

// The fade at a cut end of the task strip, the house `mask-image` fade Start's list has: `STRIP_FADE` (16 px) wide,
// or 15% of a phone's narrow strip.
const STRIP_MASK = {
  both: "[mask-image:linear-gradient(to_right,transparent,black_min(16px,15%),black_max(calc(100%-16px),85%),transparent)]",
  start: "[mask-image:linear-gradient(to_right,transparent,black_min(16px,15%))]",
  end: "[mask-image:linear-gradient(to_right,black_max(calc(100%-16px),85%),transparent)]",
};

/**
 * The task strip scrolls sideways when the bar has more tasks than room. This keeps the focused window's task whole in
 * view whenever focus moves or a task comes or goes, and reports which ends are cut so each can fade.
 */
function useTaskStrip(focusedId: string | null, taskCount: number, shown: boolean) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState({ start: false, end: false });

  const measure = useCallback(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const next = cutEnds(strip);
    setCut((old) => (old.start === next.start && old.end === next.end ? old : next));
  }, []);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    const task = [...(strip?.querySelectorAll<HTMLElement>("[data-task-id]") ?? [])].find(
      (t) => t.dataset.taskId === focusedId,
    );
    if (strip && task) {
      const left = task.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
      const to = scrollToShow({ left, width: task.offsetWidth }, strip);
      if (to !== null) strip.scrollTo({ left: to });
    }
    measure();
  }, [focusedId, taskCount, shown, measure]);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    strip.addEventListener("scroll", measure, { passive: true });
    const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resized?.observe(strip);
    return () => {
      strip.removeEventListener("scroll", measure);
      resized?.disconnect();
    };
  }, [measure, shown]);

  const mask = cut.start && cut.end ? STRIP_MASK.both : cut.start ? STRIP_MASK.start : cut.end ? STRIP_MASK.end : null;
  return { stripRef, mask };
}

export function Taskbar() {
  const showWindow = useWindowStore((s) => s.showWindow);
  const hideWindow = useWindowStore((s) => s.hideWindow);
  const maximizeWindow = useWindowStore((s) => s.maximizeWindow);
  const restoreWindow = useWindowStore((s) => s.restoreWindow);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const moveWindowToWorkspace = useWindowStore((s) => s.moveWindowToWorkspace);
  const activeWorkspace = useWindowStore((s) => s.activeWorkspace);
  const openPalette = usePaletteStore((s) => s.openPalette);

  const [startOpen, setStartOpen] = useState(false);
  // The Start menu's search field is inside this bar, so an open menu keeps the bar up.
  const hideBar = useKeyboardUp() && !startOpen;
  const startBtnRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);

  const taskPress = useLongPress<HTMLDivElement>(
    (at) => {
      const id = taskOf(at.target)?.dataset.taskId;
      if (id) setMenu({ id, x: at.clientX, y: at.clientY });
    },
    { ignore: (t) => taskOf(t) === null },
  );

  const allTasks = useWindowStore(
    useShallow((s) =>
      s.windows.map(
        (w) =>
          `${w.id}${SEP}${w.appId}${SEP}${w.isVisible ? 1 : 0}${SEP}${w.isMaximized ? 1 : 0}${SEP}${w.workspaceId}${SEP}${w.progress?.state ?? ""}${SEP}${w.progress?.value ?? ""}${SEP}${w.attention ? 1 : 0}${SEP}${w.title}`,
      ),
    ),
  ).map((k) => {
    const [id, appId, isVisible, isMaximized, workspaceId, progressState, progressValue, attention, ...titleParts] =
      k.split(SEP);
    return {
      id,
      appId,
      isVisible: isVisible === "1",
      isMaximized: isMaximized === "1",
      workspaceId: Number(workspaceId) as WorkspaceId,
      progress: progressState
        ? { state: progressState, value: progressValue ? Number(progressValue) : undefined }
        : null,
      attention: attention === "1",
      title: titleParts.join(SEP),
    };
  });

  const visibleWindows = allTasks.filter((w) => w.workspaceId === activeWorkspace);

  const focusedId = useWindowStore(() => topVisibleWindowId());
  // A phone is touch-only and under 600 px, both: a touch tablet and a narrow mouse window keep the strip.
  const touchOnly = useTouchOnly();
  const narrow = useMedia(PHONE);
  const phone = touchOnly && narrow;
  const { stripRef, mask: stripMask } = useTaskStrip(focusedId, visibleWindows.length, !phone);

  const menuWindow = menu ? allTasks.find((w) => w.id === menu.id) : undefined;

  function launchApp(appId: string) {
    openApp(appId);
  }

  function handleTaskClick(id: string) {
    const win = useWindowStore.getState().windows.find((w) => w.id === id);
    if (!win) return;
    if (!win.isVisible) {
      showWindow(id);
      focusWindow(id);
      focusIntoWindowSoon(id);
    } else if (win.id === topVisibleWindowId()) {
      hideWindow(id);
    } else {
      focusWindow(id);
      focusIntoWindowSoon(id);
    }
  }

  return (
    <div
      data-testid="taskbar"
      className={cn(
        "border-outline-variant bg-surface-container-low font-ui z-taskbar fixed inset-x-0 bottom-0 h-[44px] items-stretch border-t",
        hideBar ? "hidden" : "flex",
        "apricot:gap-1 apricot:py-[6px] apricot:pr-[12px] apricot:pl-[8px]",
        "touch:h-[56px] touch:py-[4px]",
        "phone:h-[56px] phone:gap-0 phone:py-[4px] phone:pr-[8px] phone:pl-[4px]",
      )}
    >
      <button
        ref={startBtnRef}
        onClick={() => setStartOpen((o) => !o)}
        onPointerEnter={StartMenu.preload}
        onFocus={StartMenu.preload}
        aria-haspopup="menu"
        aria-expanded={startOpen}
        aria-label="Start"
        className={cn(
          "group rounded-control relative flex shrink-0 items-center gap-2 px-4 outline-none",
          "border-outline-variant apricot:h-[32px] apricot:border-r-0 apricot:pr-[12px] apricot:pl-[8px] border-r",
          "hover:bg-surface-container-high",
          "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
          "touch:h-[48px]",
          "phone:h-[48px] phone:w-[48px] phone:justify-center phone:border-r-0 phone:px-0 phone:max-[380px]:w-[44px]",
          startOpen && "bg-primary-container text-on-primary-container apricot:border apricot:border-primary",
        )}
      >
        <span
          className={cn(
            "bg-primary apricot:hidden absolute inset-x-0 top-0 h-[2px] transition-opacity motion-reduce:transition-none",
            startOpen ? "opacity-100" : "opacity-0",
          )}
        />
        <Logo
          size={22}
          className={cn(startOpen ? "text-on-primary-container" : "text-on-surface apricot:text-primary", "shrink-0")}
        />
        <span
          className={cn(
            "font-display text-lead phone:hidden font-bold",
            startOpen ? "text-on-primary-container" : "text-on-surface",
          )}
        >
          Imbatranim<span className={startOpen ? "text-on-primary-container" : "text-primary"}>OS</span>
        </span>
      </button>

      {startOpen && <StartMenu anchorRef={startBtnRef} onClose={() => setStartOpen(false)} onOpenApp={launchApp} />}

      <button
        onClick={openPalette}
        aria-label="Search"
        title="Search (Ctrl+K)"
        className={cn(
          "group rounded-control relative flex shrink-0 items-center justify-center gap-2 px-3 outline-none",
          "border-outline-variant apricot:h-[32px] apricot:w-[32px] apricot:border-r-0 apricot:px-0 border-r",
          "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high",
          "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
          "touch:h-[48px] touch:w-[44px] touch:px-0",
          "phone:h-[48px] phone:w-[48px] phone:border-r-0 phone:px-0 phone:max-[380px]:w-[44px]",
        )}
      >
        <Search size={18} strokeWidth={1.75} className="phone:size-[20px] shrink-0" />
      </button>

      {phone ? (
        <div className="flex min-w-0 flex-1 items-center">
          <WindowsButton />
        </div>
      ) : (
        <div
          ref={stripRef}
          data-task-strip=""
          className={cn(
            "apricot:px-0 phone:gap-0 phone:px-0 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1.5",
            "motion-safe:scroll-smooth",
            stripMask,
          )}
          {...taskPress}
        >
          {visibleWindows.map((win) => {
            const app = APP_REGISTRY.find((a) => a.id === win.appId);
            const Icon = app?.icon;
            const isFocused = win.id === focusedId;
            const minimized = !win.isVisible;
            const wantsAttention = win.attention && !isFocused;
            return (
              <button
                key={win.id}
                onClick={() => handleTaskClick(win.id)}
                data-task-id={win.id}
                title={win.title}
                aria-label={taskLabel(win.title, win.progress, wantsAttention)}
                data-progress={win.progress?.state}
                data-attention={wantsAttention ? "" : undefined}
                className={cn(
                  "[-webkit-touch-callout:none]",
                  "rounded-control relative flex h-[34px] max-w-[168px] min-w-[44px] shrink-0 items-center gap-2 px-2.5 outline-none",
                  "text-control border border-transparent",
                  "apricot:h-[32px] apricot:pr-[12px] apricot:pl-[8px] apricot:font-semibold",
                  "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
                  "touch:h-[48px]",
                  "phone:h-[48px] phone:w-[48px] phone:min-w-0 phone:justify-center phone:px-0 phone:max-[380px]:w-[44px]",
                  wantsAttention
                    ? "bg-primary-container text-on-primary-container motion-safe:animate-[task-attention_700ms_ease-in-out_2]"
                    : isFocused
                      ? "border-outline-variant apricot:border-transparent bg-surface-container-high apricot:bg-surface-container text-on-surface"
                      : minimized
                        ? "text-on-surface-variant hover:bg-surface-container"
                        : "text-on-surface hover:bg-surface-container",
                )}
              >
                {win.progress && <TaskProgress state={win.progress.state} value={win.progress.value} />}
                <span
                  className={cn(
                    "bg-primary absolute inset-x-0 bottom-0 h-[2px] transition-opacity motion-reduce:transition-none",
                    "apricot:inset-x-[12px] apricot:bottom-[2px] apricot:rounded-small",
                    "phone:inset-x-[14px] phone:bottom-[4px]",
                    isFocused ? "opacity-100" : "opacity-0",
                  )}
                />
                {Icon && (
                  <Icon
                    size={16}
                    strokeWidth={1.75}
                    className={cn("apricot:text-primary phone:size-[20px] shrink-0", minimized && "opacity-60")}
                  />
                )}
                <span className={cn("phone:hidden truncate", minimized && "opacity-60")}>{win.title}</span>
              </button>
            );
          })}
        </div>
      )}

      <WorkspacePips />

      <div className="border-outline-variant apricot:border-l-0 phone:border-l-0 flex shrink-0 items-stretch border-l">
        <Tray />
      </div>

      {menu && menuWindow && (
        <TaskbarContextMenu
          x={menu.x}
          y={menu.y}
          windowTitle={menuWindow.title}
          appActions={linuxLauncherActions(menuWindow.appId).map((a) => ({
            label: a.name,
            onSelect: () => {
              void launchLinuxApp(menuWindow.appId, a.id);
              setMenu(null);
            },
          }))}
          currentWorkspace={menuWindow.workspaceId}
          isMaximized={menuWindow.isMaximized}
          onMoveToWorkspace={(id: WorkspaceId) => {
            moveWindowToWorkspace(menu.id, id);
            setMenu(null);
          }}
          onToggleMaximize={() => {
            if (menuWindow.isMaximized) {
              restoreWindow(menu.id);
            } else {
              maximizeWindow(menu.id);
            }
            setMenu(null);
          }}
          onMinimize={() => {
            hideWindow(menu.id);
            setMenu(null);
          }}
          onClose={() => {
            closeWindow(menu.id);
            setMenu(null);
          }}
          onDismiss={() => setMenu(null)}
        />
      )}
    </div>
  );
}

function taskLabel(title: string, progress: { state: string; value?: number } | null, attention: boolean): string {
  const parts = [title];
  const words = progressWords(progress);
  if (words) parts.push(words);
  if (attention) parts.push("wants attention");
  return parts.join(", ");
}

function TaskProgress({ state, value }: { state: string; value?: number | undefined }) {
  const fill = state === "error" ? "bg-error" : state === "paused" ? "bg-on-surface-variant" : "bg-primary";
  return (
    <span
      aria-hidden
      data-testid="task-progress"
      className={cn(
        "bg-surface-container-highest pointer-events-none absolute h-[3px] overflow-hidden rounded-full",
        "apricot:inset-x-[12px] apricot:bottom-[5px] phone:inset-x-[10px] phone:bottom-[7px] inset-x-[4px] bottom-[3px]",
      )}
    >
      {state === "indeterminate" ? (
        <span
          className={cn(
            "bg-primary absolute inset-y-0 left-0 w-1/3 rounded-full",
            "motion-safe:animate-[task-sweep_1.4s_ease-in-out_infinite]",
            "motion-reduce:w-full motion-reduce:bg-[repeating-linear-gradient(90deg,var(--color-primary)_0_4px,transparent_4px_8px)]",
          )}
        />
      ) : (
        <span className={cn("absolute inset-y-0 left-0 rounded-full", fill)} style={{ width: `${value ?? 100}%` }} />
      )}
    </span>
  );
}
