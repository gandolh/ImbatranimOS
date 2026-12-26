import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { chosenWindowId, useWindowStore } from "../../store/windowStore";
import { isShellSuspended } from "../../../modules/auth/store/authStore";
import { APP_REGISTRY } from "../../../manifest";
import { useDocumentedShortcuts } from "../../hooks/useRegisteredHotkeys";
import { cn } from "@imbatranim/ui";
import { focusIntoWindowSoon } from "../window/focusIntoWindow";
import { openOrAdvance, switcherOrder, commitTarget, type SwitcherState } from "./switcherModel";

/**
 * The Alt+Tab switcher: see where you are going.
 *
 * Selection is COMPONENT state — the store is untouched until commit, so Esc
 * is simply closing the overlay: z-order, the persisted layout and focus stay
 * byte-identical. (Focus-as-you-cycle would mint a z per step and corrupt the
 * very MRU order being traversed — that was the old cycle's bug.)
 *
 * Hold-Alt semantics need a keyup, which the hotkey plumbing cannot express
 * (keydown-only), so the component owns its listeners — the ShortcutsOverlay
 * precedent — and the bindings are published via useDocumentedShortcuts, the
 * documented-mod+S pattern. Window blur COMMITS the visible selection: if the
 * host OS stole focus mid-switch the Alt keyup never arrives, and eating the
 * user's switch reads worse than honoring what the overlay showed.
 *
 * The key listeners run in the CAPTURE phase on `window`: xterm
 * handles Tab and stops its keydown, so a bubbling listener never saw Alt+Tab
 * while a Terminal had the keyboard. A key the switcher acts on is stopped
 * here, so the focused app never also gets it; every other key goes on to the
 * focused element untouched.
 */
export function AltTabSwitcher() {
  const [state, setState] = useState<SwitcherState | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });
  const windows = useWindowStore((s) => s.windows);
  const boxRef = useRef<HTMLDivElement>(null);
  const selectedIndex = state?.index;

  // Rows can outgrow a short screen; the box then scrolls down, never across, and keeps the selected cell in view.
  useLayoutEffect(() => {
    if (selectedIndex === undefined) return;
    boxRef.current?.querySelector("[data-selected]")?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  useDocumentedShortcuts([
    {
      id: "window.switcher",
      keys: "alt+tab",
      description: "Switch windows (hold Alt, Tab to advance, release to commit)",
      scope: "Window management",
      note: "The host OS or browser may intercept this",
    },
    {
      id: "window.switcher-back",
      keys: "alt+shift+tab",
      description: "Switch windows backwards",
      scope: "Window management",
      note: "The host OS or browser may intercept this",
    },
  ]);

  useEffect(() => {
    const commit = () => {
      const id = commitTarget(stateRef.current);
      setState(null);
      if (!id) return;
      const store = useWindowStore.getState();
      const win = store.windows.find((w) => w.id === id);
      if (!win) return;
      const chosen = chosenWindowId(id);
      if (!win.isVisible) store.showWindow(chosen);
      store.focusWindow(chosen);
      focusIntoWindowSoon(chosen);
    };

    const take = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isShellSuspended()) return;
      if (e.key === "Tab" && e.altKey) {
        take(e);
        const dir: 1 | -1 = e.shiftKey ? -1 : 1;
        setState((prev) => {
          if (prev) return openOrAdvance(prev, prev.ids, dir);
          const { windows, activeWorkspace } = useWindowStore.getState();
          const ordered = switcherOrder(windows, activeWorkspace).map((w) => w.id);
          return openOrAdvance(null, ordered, dir);
        });
        return;
      }
      if (!stateRef.current) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        take(e);
        setState((prev) => (prev ? openOrAdvance(prev, prev.ids, 1) : prev));
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        take(e);
        setState((prev) => (prev ? openOrAdvance(prev, prev.ids, -1) : prev));
      } else if (e.key === "Enter") {
        take(e);
        commit();
      } else if (e.key === "Escape") {
        take(e);
        setState(null);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!stateRef.current) return;
      if (e.key === "Alt") {
        take(e);
        commit();
      }
    };

    const onBlur = () => {
      if (stateRef.current) commit();
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("keyup", onKeyUp, { capture: true });
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("keyup", onKeyUp, { capture: true });
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  if (!state) return null;

  const cells = state.ids
    .map((id) => windows.find((w) => w.id === id))
    .filter((w): w is NonNullable<typeof w> => w !== undefined);

  return (
    <div
      data-testid="alt-tab-switcher"
      className="z-switcher fixed inset-0 flex items-center justify-center"
      aria-hidden
    >
      {/* As many 120 px columns as fit in 80% of the screen, the box no wider than its columns: the cells wrap into
          rows, as Windows' switcher does. */}
      <div
        ref={boxRef}
        className="border-outline-variant bg-surface-container rounded-window grid max-h-[80dvh] w-max max-w-[80vw] grid-cols-[repeat(auto-fit,120px)] gap-2 overflow-x-hidden overflow-y-auto border p-3 shadow-(--k-shadow-dialog)"
      >
        {cells.map((w, i) => {
          const app = APP_REGISTRY.find((a) => a.id === w.appId);
          const Icon = app?.icon;
          const selected = i === state.index;
          return (
            <div
              key={w.id}
              data-selected={selected ? "" : undefined}
              className={cn(
                "rounded-control flex w-[120px] flex-col items-center gap-2 border px-2 py-3",
                selected
                  ? "border-primary bg-surface-container-high"
                  : "border-outline-variant bg-surface-container-low",
              )}
            >
              {Icon && (
                <Icon
                  size={28}
                  strokeWidth={1.5}
                  className={selected ? "text-on-surface" : "text-on-surface-variant"}
                />
              )}
              <span
                className={cn(
                  "font-ui text-label w-full truncate text-center",
                  selected ? "text-on-surface font-semibold" : "text-on-surface-variant",
                )}
              >
                {w.title}
                {!w.isVisible ? " (minimised)" : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
