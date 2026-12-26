/**
 * Pure idle-lock controller. DOM-free so it tests under the node
 * environment: the hook wires real listeners and media detection around it.
 *
 * Timestamp-driven like the Clock: activity only stamps
 * `lastActivity` — cheap enough to call from a throttled pointermove — and a
 * single timer fires at the computed deadline. At fire time the controller
 * re-checks the arithmetic (browsers throttle background-tab timers, and a
 * stamp may have arrived while the timer was pending) and either locks,
 * re-arms for the remainder, or — when media is playing — treats playback as
 * activity and re-arms a full period.
 *
 * Before it locks it may look at what it can't see from here: `startLook`
 * says how long that takes, and at its end everything is asked again.
 */
export type IdleLockDeps = {
  /** Idle period before locking. `null` disables the controller. */
  timeoutMs: number | null;
  onLock: () => void;
  /** A playing <audio>/<video> holds the lock, like a screensaver inhibitor. */
  isMediaPlaying: () => boolean;
  /**
   * Start a look at what `isMediaPlaying` can't see yet, and answer how many
   * ms to wait before asking it again. Null: nothing to look at, lock now.
   */
  startLook?: () => number | null;
  now?: () => number;
};

export type IdleLockController = {
  /** Stamp user activity. Never schedules work — safe to call at pointermove rate. */
  markActivity: () => void;
  /**
   * Re-evaluate immediately (visibilitychange → visible). A background tab's
   * throttled timer may fire late; this locks on time when the tab returns,
   * without a look.
   */
  checkNow: () => void;
  /** Change the period (Settings edit mid-countdown). `null` disables. */
  setTimeoutMs: (ms: number | null) => void;
  dispose: () => void;
};

export function createIdleLock(deps: IdleLockDeps): IdleLockController {
  const now = deps.now ?? Date.now;
  let timeoutMs = deps.timeoutMs;
  let lastActivity = now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  function clearTimer() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function arm(delayMs: number, mayLook = true) {
    clearTimer();
    timer = setTimeout(() => fire(mayLook), delayMs);
  }

  function fire(mayLook: boolean) {
    clearTimer();
    if (disposed || timeoutMs === null) return;
    const remaining = lastActivity + timeoutMs - now();
    if (remaining > 0) {
      arm(remaining);
      return;
    }
    if (deps.isMediaPlaying()) {
      lastActivity = now();
      arm(timeoutMs);
      return;
    }
    const lookMs = mayLook ? (deps.startLook?.() ?? null) : null;
    if (lookMs !== null) {
      arm(lookMs, false);
      return;
    }
    deps.onLock();
    lastActivity = now();
    arm(timeoutMs);
  }

  function start() {
    lastActivity = now();
    if (timeoutMs !== null) arm(timeoutMs);
  }

  start();

  return {
    markActivity: () => {
      lastActivity = now();
    },
    checkNow: () => {
      if (disposed || timeoutMs === null) return;
      if (lastActivity + timeoutMs - now() <= 0) fire(false);
    },
    setTimeoutMs: (ms) => {
      timeoutMs = ms;
      clearTimer();
      start();
    },
    dispose: () => {
      disposed = true;
      clearTimer();
    },
  };
}
