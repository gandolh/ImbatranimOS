// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNotificationStore } from "./notificationStore";

beforeEach(() => {
  useNotificationStore.setState({ notifications: [], toasts: [], dnd: false });
});

describe("notify with actions", () => {
  it("carries actions onto the item and its live toast", () => {
    const { notify } = useNotificationStore.getState();
    const id = notify({
      title: "Alarm",
      appId: "clock",
      actions: [{ label: "Snooze", payload: { action: "snooze", alarmId: 3 } }],
    });

    const item = useNotificationStore.getState().notifications.find((n) => n.id === id)!;
    expect(item.actions).toEqual([{ label: "Snooze", payload: { action: "snooze", alarmId: 3 } }]);
    expect(useNotificationStore.getState().toasts).toContain(id);
  });

  it("an item raised without actions keeps its exact old shape", () => {
    const { notify } = useNotificationStore.getState();
    const id = notify({ title: "Saved", appId: "notepad", level: "success" });
    const item = useNotificationStore.getState().notifications.find((n) => n.id === id)!;
    expect("actions" in item).toBe(false);
  });

  it("actions are JSON-round-trippable — they ride the persisted history", () => {
    const { notify } = useNotificationStore.getState();
    notify({
      title: "Deleted 3 files",
      appId: "file-manager",
      actions: [{ label: "Undo", payload: { action: "undo", batch: "abc" } }],
    });
    const [item] = useNotificationStore.getState().notifications;
    expect(JSON.parse(JSON.stringify(item))).toEqual(item);
  });

  it("Do Not Disturb still records the item (with actions) but shows no toast", () => {
    useNotificationStore.setState({ dnd: true });
    const { notify } = useNotificationStore.getState();
    const id = notify({
      title: "Alarm",
      appId: "clock",
      actions: [{ label: "Snooze", payload: { action: "snooze", alarmId: 1 } }],
    });
    expect(useNotificationStore.getState().toasts).toHaveLength(0);
    const item = useNotificationStore.getState().notifications.find((n) => n.id === id)!;
    expect(item.actions).toHaveLength(1);
  });
});

describe("a notification with a source", () => {
  it("keeps it, and leaves items without one unchanged", () => {
    const s = useNotificationStore.getState();
    s.notify({ title: "A", source: { kind: "linux", id: 2 } });
    s.notify({ title: "B" });
    const [b, a] = useNotificationStore.getState().notifications;
    expect(a.source).toEqual({ kind: "linux", id: 2 });
    expect("source" in b).toBe(false);
  });
});

describe("a notification that waited on the server", () => {
  const state = () => useNotificationStore.getState();
  const titles = () => state().notifications.map((n) => n.title);

  it("goes in unread at its time, with no toast", () => {
    vi.useFakeTimers({ now: 10_000 });
    state().notify({ title: "first" });
    vi.setSystemTime(30_000);
    state().notify({ title: "last" });
    vi.useRealTimers();
    const toasts = state().toasts;
    const id = state().addKept({ title: "between", body: "b", level: "warning" }, 20_000, 7);
    expect(titles()).toEqual(["last", "between", "first"]);
    expect(state().notifications[1]).toEqual({
      id,
      title: "between",
      body: "b",
      level: "warning",
      timestamp: 20_000,
      read: false,
      delivery: 7,
    });
    expect(state().toasts).toEqual(toasts);
    state().addKept({ title: "oldest" }, 5_000, 8);
    expect(titles()).toEqual(["last", "between", "first", "oldest"]);
  });

  it("is added once, whether it was kept or shown before", () => {
    state().addKept({ title: "kept" }, 1_000, 7);
    expect(state().addKept({ title: "kept" }, 2_000, 7)).toBeNull();
    const live = state().notify({ title: "live" }, 8);
    expect(state().notifications.find((n) => n.id === live)?.delivery).toBe(8);
    expect(state().addKept({ title: "live" }, 3_000, 8)).toBeNull();
    expect(titles()).toEqual(["live", "kept"]);
  });

  it("leaves the history at a hundred, the newest", () => {
    for (let i = 1; i <= 100; i++) state().addKept({ title: `n${i}` }, i * 10, i);
    state().addKept({ title: "new" }, 555, 101);
    expect(state().notifications).toHaveLength(100);
    expect([titles()[0], titles().at(-1)]).toEqual(["n100", "n2"]);
    expect(titles().indexOf("new")).toBe(titles().indexOf("n55") - 1);
  });
});

describe("toasts on a phone (2026-12-11)", () => {
  const original = window.innerWidth;
  const widen = (width: number) => Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  afterEach(() => widen(original));
  const raise = (title: string, level?: "error") => useNotificationStore.getState().notify({ title, level });
  const toasts = () => useNotificationStore.getState().toasts;

  it("shows one at a time and records the rest, unread", () => {
    widen(390);
    const first = raise("A");
    const second = raise("B", "error");
    expect(toasts()).toEqual([first]);
    expect(useNotificationStore.getState().notifications.map((n) => [n.id, n.read])).toEqual([
      [second, false],
      [first, false],
    ]);
  });

  it("toasts the next one raised after the live one goes", () => {
    widen(390);
    const first = raise("A");
    raise("B");
    useNotificationStore.getState().dismissToast(first);
    expect(toasts()).toEqual([]);
    const third = raise("C");
    expect(toasts()).toEqual([third]);
  });

  it("stacks them from 600 px up", () => {
    widen(600);
    const first = raise("A");
    const second = raise("B");
    expect(toasts()).toEqual([second, first]);
  });
});
