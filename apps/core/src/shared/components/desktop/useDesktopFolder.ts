import { useEffect, useEffectEvent } from "react";
import type { AppConfig } from "../../../contract";
import { isShellSuspended } from "../../../modules/auth/store/authStore";
import { useWindowStore } from "../../store/windowStore";
import { refreshDesktop, syncLaunchers, useDesktopFolderStore } from "./desktopFolder";

const POLL_MS = 15_000;

export function useDesktopFolder(shownApps: readonly AppConfig[]) {
  const entries = useDesktopFolderStore((s) => s.entries);
  const launchers = useDesktopFolderStore((s) => s.launchers);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === "visible") timer = setTimeout(tick, POLL_MS);
    };
    function tick() {
      clearTimeout(timer);
      if (isShellSuspended()) schedule();
      else void refreshDesktop().finally(schedule);
    }
    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
      else clearTimeout(timer);
    };
    tick();
    document.addEventListener("visibilitychange", onVisibility);
    const unsubscribe = useWindowStore.subscribe((now, before) => {
      if (now.windows.length < before.windows.length) tick();
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      unsubscribe();
    };
  }, []);

  const sync = useEffectEvent(() => void syncLaunchers(shownApps));
  const appsKey = shownApps.map((a) => a.id).join("\n");
  useEffect(() => {
    sync();
  }, [appsKey, entries, launchers]);

  return { entries, launchers };
}
