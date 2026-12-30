/**
 * Keeps the screen on for as long as a Linux app in sight asks for it, as a video player does while it plays, with the
 * browser's Screen Wake Lock. The browser takes the lock back when the page is hidden, so it is asked for again when
 * the page shows. A browser without it, a page without https or a refusal changes nothing: the screen turns off as ever.
 */
export class KeepAwake {
  private wanted = false;
  private lock: WakeLockSentinel | null = null;

  private readonly onVisibility = () => void this.ask();

  set(on: boolean): void {
    if (on === this.wanted) return;
    this.wanted = on;
    if (on) {
      document.addEventListener("visibilitychange", this.onVisibility);
      void this.ask();
    } else {
      document.removeEventListener("visibilitychange", this.onVisibility);
      if (this.lock) letGo(this.lock);
      this.lock = null;
    }
  }

  private held(): boolean {
    return this.lock !== null && !this.lock.released;
  }

  private async ask(): Promise<void> {
    if (this.held() || document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
    const lock = await navigator.wakeLock.request("screen").catch(() => null);
    if (!lock) return;
    // The app may have stopped asking meanwhile, or a second question may have been answered first.
    if (this.wanted && !this.held()) this.lock = lock;
    else letGo(lock);
  }
}

function letGo(lock: WakeLockSentinel): void {
  void lock.release().catch(() => undefined);
}
