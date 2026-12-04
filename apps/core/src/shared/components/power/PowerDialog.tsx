import { useState } from "react";
import { Button, Dialog, cn } from "@imbatranim/ui";
import { useRegisteredHotkeys } from "../../hooks/useRegisteredHotkeys";
import { SESSION_ACTIONS } from "./sessionActions";

/**
 * The power menu (brief 130): Start's two ways out of the desktop in one small dialog, as GNOME's
 * Ctrl+Alt+Delete dialog and Android's power menu hold theirs.
 *
 * No page ever sees the power button: every system acts on it first. So Ctrl+Alt+End opens it, the key remote
 * desktops use for Ctrl+Alt+Delete since Windows keeps that one; Ctrl+Alt+Delete works where the system passes
 * it on, and so does a power key, should one ever arrive. See wiki/browser-key-limits.md.
 */
export function PowerDialog() {
  const [open, setOpen] = useState(false);

  useRegisteredHotkeys([
    {
      id: "power.open",
      keys: "ctrl+alt+end",
      alsoKeys: ["ctrl+alt+delete", "power"],
      description: "Open the power menu",
      scope: "Global",
      note: "The power button itself never reaches a page. Ctrl+Alt+Delete works only where the system lets it through",
      handler: () => setOpen(true),
    },
  ]);

  return (
    <Dialog open={open} onOpenChange={setOpen} title="Power" className="w-[320px]">
      <div className="flex flex-col gap-2">
        {SESSION_ACTIONS.map((action, i) => {
          const Icon = action.icon;
          return (
            <Button
              key={action.id}
              data-autofocus={i === 0 ? "" : undefined}
              onClick={() => {
                setOpen(false);
                action.run();
              }}
              className={cn(
                "h-[44px] justify-start font-semibold",
                action.id === "log-off" && "group/off hover:bg-error-container hover:text-on-error-container",
              )}
            >
              <Icon
                size={16}
                strokeWidth={1.75}
                className={cn(
                  "text-on-surface-variant",
                  action.id === "log-off" && "group-hover/off:text-on-error-container",
                )}
              />
              {action.label}
            </Button>
          );
        })}
      </div>
      <div className="mt-3 flex justify-end">
        <Button onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </Dialog>
  );
}
