// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
