import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { openApp } from "../../intents/openApp";
import { useNotificationStore, type NotificationItem } from "../../store/notificationStore";
import { activateNotification } from "./activation";
import { NotificationIcon } from "./NotificationIcon";
import { levelStripeClass } from "./levelStyle";

const AUTO_DISMISS_MS = 6000;

function Toast({ item }: { item: NotificationItem }) {
  const dismissToast = useNotificationStore((s) => s.dismissToast);
  const markRead = useNotificationStore((s) => s.markRead);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (item.level === "error") return;
    if (held) return;
    const id = setTimeout(() => dismissToast(item.id), AUTO_DISMISS_MS);
    return () => clearTimeout(id);
  }, [item.id, item.level, dismissToast, held]);

  const clickable = Boolean(item.appId || item.source);
  const close = () => {
    markRead(item.id);
    dismissToast(item.id);
  };
  const activate = (payload?: unknown) => {
    if (activateNotification(item)) {
      close();
      return;
    }
    const appId = item.appId;
    if (!appId) return;
    openApp(appId, payload, payload === undefined ? undefined : { appId });
    close();
  };

  return (
    <div
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
      className={cn(
        "font-ui rounded-menu pointer-events-auto relative flex w-80 items-start gap-2.5 overflow-hidden",
        "border-outline-variant bg-surface-container-low border py-2.5 pr-2 pl-3",
        "shadow-(--k-shadow-toast)",
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-[3px]", levelStripeClass(item.level))} />
      <NotificationIcon appId={item.appId} level={item.level} size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "min-w-0",
            clickable && "[@media(hover:none)_and_(pointer:coarse)]:min-h-target cursor-pointer",
          )}
          onClick={clickable ? () => activate() : undefined}
          role={clickable ? "button" : undefined}
          tabIndex={clickable ? 0 : undefined}
          onKeyDown={
            clickable
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    activate();
                  }
                }
              : undefined
          }
        >
          <div className="text-on-surface text-control truncate font-semibold">{item.title}</div>
          {item.body && <div className="text-on-surface-variant text-label mt-0.5 break-words">{item.body}</div>}
        </div>

        {item.actions && item.actions.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {item.actions.map((action, i) => (
              <button
                key={`${action.label}-${i}`}
                onClick={(e) => {
                  e.stopPropagation();
                  activate(action.payload);
                }}
                className={cn(
                  "rounded-control border-outline-variant text-on-surface hover:bg-primary hover:text-on-primary hover:border-primary text-label border px-2 py-0.5 outline-none",
                  "[@media(hover:none)_and_(pointer:coarse)]:h-target [@media(hover:none)_and_(pointer:coarse)]:px-3",
                  "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
                )}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          dismissToast(item.id);
        }}
        aria-label="Dismiss notification"
        className={cn(
          "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface flex shrink-0 items-center justify-center p-1 outline-none",
          "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
          "[@media(hover:none)_and_(pointer:coarse)]:size-target",
        )}
      >
        <X size={13} strokeWidth={2} />
      </button>
    </div>
  );
}

/**
 * Fixed bottom-right stack of live toasts, anchored above the taskbar. The host
 * overlay is pointer-events-none so it never blocks the desktop/taskbar; only
 * the toasts themselves take pointer events.
 */
export function ToastHost() {
  const toasts = useNotificationStore((s) => s.toasts);
  const byId = useNotificationStore((s) => s.notifications);
  const items = toasts
    .map((id) => byId.find((n) => n.id === id))
    .filter((n): n is NotificationItem => n !== undefined)
    .slice(0, 5);

  const stackRef = useRef<HTMLDivElement>(null);

  if (items.length === 0) return null;

  return (
    <div
      ref={stackRef}
      className="z-toast phone:bottom-[68px] pointer-events-none fixed right-3 bottom-[56px] flex flex-col gap-2"
    >
      {items.map((item) => (
        <Toast key={item.id} item={item} />
      ))}
    </div>
  );
}
