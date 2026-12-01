const TOAST_DEDUPE_MS = 5_000;

const lastToastAt = new Map<string, number>();

/** True when this app's crash should raise a notification. Records the decision. */
export function shouldReportCrash(appId: string, now = Date.now()): boolean {
  const previous = lastToastAt.get(appId) ?? 0;
  if (now - previous < TOAST_DEDUPE_MS) return false;
  lastToastAt.set(appId, now);
  return true;
}

/** Forget the history. For tests, and for nothing else. */
export function resetCrashToastHistory(): void {
  lastToastAt.clear();
}
