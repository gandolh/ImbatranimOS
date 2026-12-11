import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import dayjs from "dayjs";
import { Popover } from "@imbatranim/ui";
import { cn } from "@imbatranim/ui";
import { api } from "../../../lib/axios";
import { PHONE } from "../../../lib/phone";
import { useMedia } from "../../lib/useMedia";
import { notify, useNotificationStore } from "../../store/notificationStore";
import { NotificationPanel } from "../notifications/NotificationPanel";
import { lazyPart } from "../lazyPart";
import { readTrayStats } from "./trayStats";
import { TrayVolume } from "./TrayVolume";

const NotificationSheet = lazyPart("Notifications", () =>
  import("../notifications/NotificationSheet").then((m) => m.NotificationSheet),
);

const DISK_WARN_PERCENT = 90;

const toGb = (bytes: number) => (bytes / 1024 ** 3).toFixed(1);

function MiniCalendar() {
  const today = dayjs();
  const startOfMonth = today.startOf("month");
  const daysInMonth = today.daysInMonth();
  const startDow = startOfMonth.day();

  const cells: (number | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <div className="font-ui p-3" style={{ minWidth: 208 }}>
      <div className="text-on-surface text-control mb-2 text-center font-semibold">{today.format("MMMM YYYY")}</div>
      <table className="text-label w-full border-collapse">
        <thead>
          <tr>
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <th key={d} className="text-on-surface-variant pb-1 text-center font-medium" style={{ width: "14.28%" }}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, wi) => (
            <tr key={wi}>
              {week.map((day, di) => (
                <td
                  key={di}
                  className={cn(
                    "py-0.5 text-center",
                    day === today.date() ? "bg-primary text-on-primary font-semibold" : "text-on-surface",
                    !day && "opacity-0",
                  )}
                >
                  {day ?? ""}
                </td>
              ))}
              {Array.from({ length: 7 - week.length }).map((_, di) => (
                <td key={`pad-${di}`} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The popover's panel is in the Tray's own code: a popover placed before a lazy panel arrived kept the empty box's
 * corner, and on a touch screen the panel then ran off it. Under 600 px the panel is a bottom sheet in a layer that ends
 * at the taskbar's top, as Start's phone sheet does; its code (the kit's drawer) loads once the Tray is up on a phone,
 * so no other screen downloads it. While the sheet is open its modal backdrop takes every tap, the bell's too.
 */
function NotificationBell() {
  const [open, setOpen] = useState(false);
  const phone = useMedia(PHONE);
  const layer = useRef<HTMLDivElement>(null);
  const unread = useNotificationStore((s) => s.notifications.reduce((n, x) => n + (x.read ? 0 : 1), 0));
  const dnd = useNotificationStore((s) => s.dnd);
  const close = () => setOpen(false);

  const bell = (
    <button
      type="button"
      onClick={phone ? () => setOpen(true) : undefined}
      aria-haspopup={phone ? "dialog" : undefined}
      aria-expanded={phone ? open : undefined}
      aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ""}`}
      className={cn(
        "relative",
        "rounded-control flex h-full cursor-pointer items-center justify-center px-2.5 outline-none",
        "apricot:w-[32px] apricot:px-0 touch:w-[44px] touch:px-0 phone:w-[48px] phone:px-0 phone:max-[380px]:w-[44px]",
        "text-on-surface-variant hover:bg-surface-container-high",
        "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
      )}
    >
      <Bell size={18} strokeWidth={1.75} className={cn(dnd && "opacity-50")} />
      {unread > 0 && (
        <span
          className="bg-primary text-on-primary text-label rounded-small absolute top-0 right-0 flex h-[15px] min-w-[15px] items-center justify-center px-0.5 leading-none font-semibold tabular-nums"
          aria-hidden
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </button>
  );

  if (phone) {
    return (
      <>
        {bell}
        {createPortal(
          <div
            ref={layer}
            data-notification-layer=""
            className="z-start pointer-events-none fixed inset-x-0 top-0 bottom-(--k-dialog-inset) **:pointer-events-auto"
          />,
          document.body,
        )}
        <NotificationSheet open={open} onOpenChange={setOpen} layer={layer} />
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen} trigger={bell} label="Notifications">
      <NotificationPanel onClose={close} />
    </Popover>
  );
}

export function Tray() {
  const [now, setNow] = useState(() => dayjs());

  useEffect(() => {
    const id = setInterval(() => setNow(dayjs()), 15_000);
    return () => clearInterval(id);
  }, []);

  const { data } = useQuery<unknown>({
    queryKey: ["system-stats"],
    queryFn: () => api.get("/system/stats").then((r) => r.data),
    refetchInterval: 60_000,
    staleTime: 55_000,
  });
  const { load, diskPercent } = readTrayStats(data);

  const warnedRef = useRef(false);
  useEffect(() => {
    if (diskPercent === null || diskPercent < DISK_WARN_PERCENT) return;
    if (warnedRef.current) return;
    warnedRef.current = true;
    notify({
      title: "Disk almost full",
      body: `The volume is ${Math.round(diskPercent)}% full. Free some space. Settings › Storage shows what is using it.`,
      level: "warning",
    });
  }, [diskPercent]);

  return (
    <div className="phone:gap-0 phone:pr-0 flex h-full items-center gap-1 pr-1">
      {load && (
        <span
          className="text-on-surface-variant text-label phone:hidden inline px-2 whitespace-nowrap tabular-nums"
          title="CPU / RAM"
          data-tray-load=""
        >
          {Math.round(load.cpuPercent)}% · {toGb(load.memUsedBytes)}/{toGb(load.memTotalBytes)} GB
        </span>
      )}

      <div className="bg-outline-variant phone:hidden h-[20px] w-px" />

      <TrayVolume />
      <NotificationBell />

      <div className="bg-outline-variant phone:hidden h-[20px] w-px" />

      <Popover
        trigger={
          <button
            type="button"
            className={cn(
              "rounded-control flex h-full shrink-0 cursor-pointer flex-col items-end justify-center px-3 outline-none",
              "apricot:pr-[4px] apricot:pl-[6px] phone:px-[4px]",
              "text-on-surface hover:bg-surface-container-high",
              "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
            )}
          >
            <span className="text-control phone:text-subhead font-semibold tabular-nums">{now.format("HH:mm")}</span>
            <span className="text-on-surface-variant text-label whitespace-nowrap tabular-nums">
              {now.format("ddd, DD MMM")}
            </span>
          </button>
        }
      >
        <MiniCalendar />
      </Popover>
    </div>
  );
}
