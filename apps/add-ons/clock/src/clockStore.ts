import { create } from "zustand";
import {
  DEFAULT_TIMER_MS,
  complete,
  createTimer,
  pause,
  reset,
  setDuration,
  start,
  type TimerEntry,
} from "./timerModel";

type StopwatchState = {
  startedAt: number | null;
  accumulatedMs: number;
  running: boolean;
  laps: number[];
};

export type RingingAlarm = {
  alarmId: number;
  label: string;
  time: string;
  at: number;
};

const initialStopwatch: StopwatchState = {
  startedAt: null,
  accumulatedMs: 0,
  running: false,
  laps: [],
};

const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `c-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;

export const MAX_TIMERS = 8;

type ClockStore = {
  stopwatch: StopwatchState;
  startStopwatch: () => void;
  stopStopwatch: () => void;
  lapStopwatch: () => void;
  resetStopwatch: () => void;

  timers: TimerEntry[];
  addTimer: (label: string, durationMs: number) => void;
  removeTimer: (id: string) => void;
  setTimerDuration: (id: string, ms: number) => void;
  setTimerLabel: (id: string, label: string) => void;
  startTimer: (id: string) => void;
  pauseTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  completeTimer: (id: string) => void;

  ringing: RingingAlarm[];
  ringAlarm: (entry: RingingAlarm) => void;
  clearRinging: (alarmId: number) => void;
};

const initialTimers = (): TimerEntry[] => [createTimer(newId(), "", DEFAULT_TIMER_MS)];

function mapTimer(timers: TimerEntry[], id: string, fn: (timer: TimerEntry) => TimerEntry): TimerEntry[] {
  return timers.map((t) => (t.id === id ? fn(t) : t));
}

export const useClockStore = create<ClockStore>()((set) => ({
  stopwatch: initialStopwatch,
  startStopwatch: () =>
    set((s) => (s.stopwatch.running ? s : { stopwatch: { ...s.stopwatch, running: true, startedAt: Date.now() } })),
  stopStopwatch: () =>
    set((s) => {
      if (!s.stopwatch.running || s.stopwatch.startedAt === null) return s;
      return {
        stopwatch: {
          ...s.stopwatch,
          running: false,
          startedAt: null,
          accumulatedMs: s.stopwatch.accumulatedMs + (Date.now() - s.stopwatch.startedAt),
        },
      };
    }),
  lapStopwatch: () =>
    set((s) => {
      const { stopwatch } = s;
      const elapsed =
        stopwatch.accumulatedMs +
        (stopwatch.running && stopwatch.startedAt !== null ? Date.now() - stopwatch.startedAt : 0);
      return { stopwatch: { ...stopwatch, laps: [elapsed, ...stopwatch.laps] } };
    }),
  resetStopwatch: () => set({ stopwatch: initialStopwatch }),

  timers: initialTimers(),
  addTimer: (label, durationMs) =>
    set((s) =>
      s.timers.length >= MAX_TIMERS ? s : { timers: [...s.timers, createTimer(newId(), label, durationMs)] },
    ),
  removeTimer: (id) => set((s) => ({ timers: s.timers.filter((t) => t.id !== id) })),
  setTimerDuration: (id, ms) => set((s) => ({ timers: mapTimer(s.timers, id, (t) => setDuration(t, ms)) })),
  setTimerLabel: (id, label) => set((s) => ({ timers: mapTimer(s.timers, id, (t) => ({ ...t, label })) })),
  startTimer: (id) => set((s) => ({ timers: mapTimer(s.timers, id, (t) => start(t, Date.now())) })),
  pauseTimer: (id) => set((s) => ({ timers: mapTimer(s.timers, id, (t) => pause(t, Date.now())) })),
  resetTimer: (id) => set((s) => ({ timers: mapTimer(s.timers, id, reset) })),
  completeTimer: (id) => set((s) => ({ timers: mapTimer(s.timers, id, complete) })),

  ringing: [],
  ringAlarm: (entry) =>
    set((s) => (s.ringing.some((r) => r.alarmId === entry.alarmId) ? s : { ringing: [...s.ringing, entry] })),
  clearRinging: (alarmId) => set((s) => ({ ringing: s.ringing.filter((r) => r.alarmId !== alarmId) })),
}));

export function getClockState() {
  return useClockStore.getState();
}
