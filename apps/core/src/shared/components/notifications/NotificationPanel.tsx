import { useEffect } from "react";
import { BellOff, CheckCheck, Trash2, X } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { ScrollArea } from "@imbatranim/ui";
import { Toggle } from "@imbatranim/ui";
import { openApp } from "../../intents/openApp";
import { useNotificationStore, type NotificationItem } from "../../store/notificationStore";
import { activateNotification } from "./activation";
import { NotificationIcon } from "./NotificationIcon";
import { levelStripeClass, formatRelative } from "./levelStyle";

function Row({ item, onOpen }: { item: NotificationItem; onOpen: () => void }) {
  const remove = useNotificationStore((s) => s.remove);
  const clickable = Boolean(item.appId || item.source);

  return (
    <div
      className={cn(
        "group border-outline-variant/60 relative flex items-start gap-2.5 border-b py-2 pr-1 pl-3 last:border-b-0",
        clickable && "hover:bg-surface-container-high cursor-pointer",
      )}
      onClick={clickable ? onOpen : undefined}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpen();
              }
            }
          : undefined
      }
    >
      <span className={cn("absolute inset-y-0 left-0 w-[3px]", levelStripeClass(item.level))} />
      <NotificationIcon appId={item.appId} level={item.level} size={15} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-on-surface text-control truncate font-semibold">{item.title}</div>
        {item.body && <div className="text-on-surface-variant text-label mt-0.5 break-words">{item.body}</div>}
        <div className="text-on-surface-variant text-label mt-0.5 tabular-nums">{formatRelative(item.timestamp)}</div>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          remove(item.id);
        }}
        aria-label="Remove notification"
        className={cn(
          "text-on-surface-variant hover:bg-surface-container hover:text-on-surface flex shrink-0 items-center justify-center p-1 opacity-0 outline-none group-hover:opacity-100",
          "focus-visible:ring-primary focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset",
          "[@media(hover:none)_and_(pointer:coarse)]:size-target [@media(hover:none)_and_(pointer:coarse)]:opacity-100",
        )}
      >
        <X size={12} strokeWidth={2} />
      </button>
    </div>
  );
}

const TOUCH_BUTTON =
  "[@media(hover:none)_and_(pointer:coarse)]:size-target flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high focus-visible:ring-primary p-1 outline-none focus-visible:ring-2 focus-visible:ring-inset";

/** Do Not Disturb, Mark all read and Clear all: the panel's toolbar, or in the phone's sheet the title row's actions. */
export function NotificationActions() {
  const dnd = useNotificationStore((s) => s.dnd);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const clearAll = useNotificationStore((s) => s.clearAll);
  const setDnd = useNotificationStore((s) => s.setDnd);

  return (
    <div className="flex items-center gap-1">
      <Toggle
        pressed={dnd}
        onPressedChange={setDnd}
        title={dnd ? "Do not disturb is on" : "Do not disturb is off"}
        className={cn(
          "rounded-control text-label flex items-center gap-1 px-1.5 py-1 outline-none",
          "[@media(hover:none)_and_(pointer:coarse)]:h-target [@media(hover:none)_and_(pointer:coarse)]:px-3",
          "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
          dnd
            ? "bg-primary-container text-on-primary-container"
            : "text-on-surface-variant hover:bg-surface-container-high",
        )}
      >
        <BellOff size={12} strokeWidth={2} />
        DND
      </Toggle>
      <button onClick={markAllRead} title="Mark all read" className={TOUCH_BUTTON}>
        <CheckCheck size={14} strokeWidth={2} />
      </button>
      <button onClick={clearAll} title="Clear all" className={TOUCH_BUTTON}>
        <Trash2 size={14} strokeWidth={2} />
      </button>
    </div>
  );
}

/**
 * The notification history: the tray popover's body with its title and toolbar, or with `sheet` only the list, for
 * the phone's bottom sheet, which has its own title row (the toolbar sits in it as `NotificationActions`) and
 * scrolls on its own.
 */
export function NotificationPanel({ onClose, sheet = false }: { onClose: () => void; sheet?: boolean }) {
  const notifications = useNotificationStore((s) => s.notifications);
  const markAllRead = useNotificationStore((s) => s.markAllRead);

  useEffect(() => {
    markAllRead();
  }, [markAllRead]);

  const rows = notifications.map((item) => (
    <Row
      key={item.id}
      item={item}
      onOpen={() => {
        if (!activateNotification(item) && item.appId) openApp(item.appId);
        onClose();
      }}
    />
  ));

  return (
    <div className={cn("font-ui flex flex-col", !sheet && "max-h-[420px] w-[min(320px,calc(100vw-18px))]")}>
      {!sheet && (
        <div className="border-outline-variant flex items-center justify-between border-b px-3 py-2 [@media(hover:none)_and_(pointer:coarse)]:py-1">
          <span className="text-on-surface text-control font-semibold">Notifications</span>
          <NotificationActions />
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="text-on-surface-variant text-label px-3 py-8 text-center">No notifications</div>
      ) : sheet ? (
        <div>{rows}</div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">{rows}</ScrollArea>
      )}
    </div>
  );
}
