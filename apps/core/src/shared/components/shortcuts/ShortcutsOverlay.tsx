import { useEffect, useState } from "react";
import { Dialog } from "@imbatranim/ui";
import {
  bindingsOfShortcut,
  formatKeys,
  groupShortcuts,
  isTextEntry,
  useShortcutStore,
} from "../../hooks/shortcutRegistry";

const isMac = () => typeof navigator !== "undefined" && /mac/i.test(navigator.platform);

/** The rendered shortcut list — shared by the overlay and the Settings section. */
export function ShortcutList() {
  const shortcuts = useShortcutStore((s) => s.shortcuts);
  const groups = groupShortcuts(Object.values(shortcuts));
  const mac = isMac();

  if (groups.length === 0) {
    return <div className="text-on-surface-variant font-ui text-control py-8 text-center">No shortcuts registered</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map(([scope, list]) => (
        <section key={scope}>
          <h3 className="font-ui text-on-surface-variant text-label mb-1.5 font-semibold">{scope}</h3>
          <div className="rounded-control border-outline-variant border">
            {list.map((s, i) => (
              <div
                key={s.id}
                className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-1.5 ${
                  i > 0 ? "border-outline-variant border-t" : ""
                }`}
              >
                <div className="min-w-0 flex-auto">
                  <div className="font-ui text-on-surface text-control">{s.description}</div>
                  {s.note && (
                    <div className="font-ui text-on-surface-variant text-label mt-0.5 w-0 min-w-full">{s.note}</div>
                  )}
                </div>
                <span className="font-ui text-on-surface-variant text-label flex max-w-full shrink-0 flex-wrap items-baseline gap-x-1.5 gap-y-1">
                  {bindingsOfShortcut(s).map((keys, k) => (
                    <span key={keys} className="flex items-baseline gap-1.5">
                      {k > 0 && "or"}
                      <kbd className="rounded-small bg-surface-container-low border-outline-variant border px-1.5 py-0.5 tabular-nums">
                        {formatKeys(keys, mac)}
                      </kbd>
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * `?` / F1 opens the shortcut list.
 *
 * Deliberately not routed through `useRegisteredHotkeys`: those are modifier
 * combinations, whereas `?` is a bare printable character. It must only act
 * when the user is not typing, or it would swallow a question mark in Notepad
 * — and every keystroke in the Terminal, which reads through a hidden
 * textarea.
 */
export function ShortcutsOverlay() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }
      if (e.key !== "?") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTextEntry(e.target)) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen} title="Keyboard shortcuts">
      <ShortcutList />
    </Dialog>
  );
}
