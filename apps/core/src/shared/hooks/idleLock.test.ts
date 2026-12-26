import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIdleLock, type IdleLockController } from "./idleLock";

describe("createIdleLock", () => {
  let onLock: ReturnType<typeof vi.fn<() => void>>;
  let mediaPlaying: boolean;
  let ctl: IdleLockController | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    onLock = vi.fn();
    mediaPlaying = false;
  });

  afterEach(() => {
    ctl?.dispose();
    ctl = undefined;
    vi.useRealTimers();
  });

  function make(timeoutMs: number | null) {
    ctl = createIdleLock({
      timeoutMs,
      onLock,
      isMediaPlaying: () => mediaPlaying,
    });
    return ctl;
  }

  it("locks exactly at expiry with no activity", () => {
    make(60_000);
    vi.advanceTimersByTime(59_999);
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("activity defers the lock by a full period from the stamp", () => {
    make(60_000);
    vi.advanceTimersByTime(45_000);
    ctl!.markActivity();
    vi.advanceTimersByTime(59_999);
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("repeated activity keeps deferring without timer churn", () => {
    make(60_000);
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(30_000);
      ctl!.markActivity();
    }
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("null timeout never locks", () => {
    make(null);
    vi.advanceTimersByTime(24 * 60 * 60_000);
    expect(onLock).not.toHaveBeenCalled();
  });

  it("playing media suppresses the lock and restarts the period", () => {
    make(60_000);
    mediaPlaying = true;
    vi.advanceTimersByTime(60_000);
    expect(onLock).not.toHaveBeenCalled();
    mediaPlaying = false;
    vi.advanceTimersByTime(59_999);
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("setTimeoutMs mid-countdown re-arms from now", () => {
    make(30 * 60_000);
    vi.advanceTimersByTime(20 * 60_000);
    ctl!.setTimeoutMs(5 * 60_000);
    vi.advanceTimersByTime(4 * 60_000 + 59_999);
    expect(onLock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("setTimeoutMs(null) disables a pending lock", () => {
    make(60_000);
    ctl!.setTimeoutMs(null);
    vi.advanceTimersByTime(10 * 60_000);
    expect(onLock).not.toHaveBeenCalled();
  });

  it("checkNow locks immediately once the deadline has passed (throttled tab)", () => {
    const start = Date.now();
    let fakeNow = start;
    ctl = createIdleLock({
      timeoutMs: 60_000,
      onLock,
      isMediaPlaying: () => false,
      now: () => fakeNow,
    });
    fakeNow = start + 61_000;
    ctl.checkNow();
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("dispose stops everything", () => {
    make(60_000);
    ctl!.dispose();
    vi.advanceTimersByTime(10 * 60_000);
    expect(onLock).not.toHaveBeenCalled();
  });

  describe("with something to look at before it decides", () => {
    /** Each look takes 4 s; `looks` counts them. */
    let looks: number;
    let lookMs: number | null;
    beforeEach(() => {
      looks = 0;
      lookMs = 4000;
      ctl = createIdleLock({
        timeoutMs: 60_000,
        onLock,
        isMediaPlaying: () => mediaPlaying,
        startLook: () => {
          looks++;
          return lookMs;
        },
      });
    });

    it("looks at the deadline and locks at the end of a look that found nothing", () => {
      vi.advanceTimersByTime(59_999);
      expect(looks).toBe(0);
      vi.advanceTimersByTime(1);
      expect(looks).toBe(1);
      vi.advanceTimersByTime(3999);
      expect(onLock).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(onLock).toHaveBeenCalledTimes(1);
      expect(looks).toBe(1);
    });

    it("starts a whole period at the end of a look that found drawing, and looks again after it", () => {
      vi.advanceTimersByTime(62_000);
      mediaPlaying = true;
      vi.advanceTimersByTime(2000);
      mediaPlaying = false;
      vi.advanceTimersByTime(63_999);
      expect(onLock).not.toHaveBeenCalled();
      expect(looks).toBe(2);
      vi.advanceTimersByTime(1);
      expect(onLock).toHaveBeenCalledTimes(1);
    });

    it("does not look, and does not lock, while media plays or a window in sight draws", () => {
      mediaPlaying = true;
      vi.advanceTimersByTime(10 * 60_000);
      expect(looks).toBe(0);
      expect(onLock).not.toHaveBeenCalled();
    });

    it("locks at the deadline itself when there is nothing to look at", () => {
      lookMs = null;
      vi.advanceTimersByTime(59_999);
      expect(onLock).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(onLock).toHaveBeenCalledTimes(1);
    });

    it("works the deadline out again from activity during a look", () => {
      vi.advanceTimersByTime(63_000);
      ctl!.markActivity();
      vi.advanceTimersByTime(59_999);
      expect(onLock).not.toHaveBeenCalled();
      expect(looks).toBe(1);
      vi.advanceTimersByTime(1);
      expect(looks).toBe(2);
      vi.advanceTimersByTime(4000);
      expect(onLock).toHaveBeenCalledTimes(1);
    });

    it("decides at once when the tab returns after the deadline, without a look and also during one", () => {
      ctl!.checkNow();
      expect(onLock).not.toHaveBeenCalled();
      vi.setSystemTime(Date.now() + 61_000);
      ctl!.checkNow();
      expect(onLock).toHaveBeenCalledTimes(1);
      expect(looks).toBe(0);

      vi.advanceTimersByTime(61_000);
      expect(looks).toBe(1);
      ctl!.checkNow();
      expect(onLock).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(4000);
      expect(onLock).toHaveBeenCalledTimes(2);
    });

    it("counts a machine that slept through the deadline as idle, and activity before a changed period too", () => {
      vi.setSystemTime(Date.now() + 3_600_000);
      vi.advanceTimersByTime(64_000);
      expect(onLock).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(61_000);
      ctl!.setTimeoutMs(60_000);
      vi.advanceTimersByTime(63_999);
      expect(onLock).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1);
      expect(onLock).toHaveBeenCalledTimes(2);
    });

    it("decides nothing once it is disposed during a look", () => {
      vi.advanceTimersByTime(61_000);
      ctl!.dispose();
      vi.advanceTimersByTime(10 * 60_000);
      expect(onLock).not.toHaveBeenCalled();
    });
  });
});
