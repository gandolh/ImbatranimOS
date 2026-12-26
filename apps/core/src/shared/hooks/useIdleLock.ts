import { useEffect } from "react";
import { createIdleLock } from "./idleLock";
import { useSecurityStore } from "../store/securityStore";
import { useAuthStore } from "../../modules/auth/store/authStore";
import { linuxWindowsDrawing, lookAtCoveredWindows } from "../../modules/linux-windows/linuxWindowsStore";
import { linuxSound } from "../../modules/linux-windows/sound";

/**
 * Auto-lock after idle (overlay since the lock keeps the desktop work). The desktop stays
 * mounted behind the lock now, so this hook keeps running while the screen is
 * covered — the controller already re-arms after firing, and `lock()` is
 * idempotent, so a second due deadline while locked is a no-op.
 *
 * Locking uses the exact Start-menu path (`lock()`): one lock implementation,
 * no parallel state. The session cookie stays valid; the cover is a
 * screensaver, and uncovering asks only that the session is still live.
 */
export function useIdleLock(): void {
  const minutes = useSecurityStore((s) => s.idleLockMinutes);
  const lock = useAuthStore((s) => s.lock);

  useEffect(() => {
    if (minutes === 0) return;

    const ctl = createIdleLock({
      timeoutMs: minutes * 60_000,
      onLock: () => lock(),
      isMediaPlaying: () =>
        Array.from(document.querySelectorAll<HTMLMediaElement>("audio, video")).some((m) => !m.paused && !m.ended) ||
        linuxWindowsDrawing() ||
        linuxSound.playing(),
      startLook: lookAtCoveredWindows,
    });

    let lastStamp = 0;
    const onActivity = () => {
      const t = Date.now();
      if (t - lastStamp < 1000) return;
      lastStamp = t;
      ctl.markActivity();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") ctl.checkNow();
    };

    const events: (keyof WindowEventMap)[] = ["pointerdown", "pointermove", "keydown", "wheel"];
    for (const e of events) window.addEventListener(e, onActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      for (const e of events) window.removeEventListener(e, onActivity);
      document.removeEventListener("visibilitychange", onVisibility);
      ctl.dispose();
    };
  }, [minutes, lock]);
}
