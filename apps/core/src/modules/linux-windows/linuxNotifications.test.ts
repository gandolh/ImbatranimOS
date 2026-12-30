// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWindowStore } from "../../shared/store/windowStore";
import { activateNotification } from "../../shared/components/notifications/activation";
import { useNotificationStore } from "../../shared/store/notificationStore";
import { LinuxNotifications, notifyAppStopped } from "./linuxNotifications";

const store = () => useNotificationStore.getState();

let sent: object[];
let bridge: LinuxNotifications;

beforeEach(() => {
  bridge?.dispose();
  useNotificationStore.setState({ notifications: [], toasts: [] });
  sent = [];
  bridge = new LinuxNotifications((m) => sent.push(m));
});

describe("a Linux app's notifications", () => {
  it("show as OS notifications under the app's name", () => {
    bridge.show({ id: 1, app: "Firefox", summary: "Hi", body: "from a page" });
    expect(store().notifications).toMatchObject([{ title: "Firefox: Hi", body: "from a page", level: "info" }]);
    expect(store().toasts).toHaveLength(1);
    bridge.show({ id: 2, app: "", summary: "No name", body: "" });
    expect(store().notifications[0]).toMatchObject({ title: "No name", body: undefined });
  });

  it("replace the one they update, without telling the app it closed", () => {
    bridge.show({ id: 1, app: "App", summary: "Downloading", body: "10%" });
    bridge.show({ id: 1, app: "App", summary: "Downloading", body: "90%" });
    expect(store().notifications.map((n) => n.body)).toEqual(["90%"]);
    expect(sent).toEqual([]);
  });

  it("tell the app when the owner closes one, once", () => {
    bridge.show({ id: 7, app: "App", summary: "S", body: "" });
    const osId = store().notifications[0].id;
    store().dismissToast(osId);
    expect(sent).toEqual([]);
    store().remove(osId);
    store().clearAll();
    expect(sent).toEqual([{ type: "notification_closed", id: 7 }]);
  });

  it("go when the app closes them, and that tells nobody", () => {
    bridge.show({ id: 3, app: "App", summary: "S", body: "" });
    bridge.close(3);
    bridge.close(3);
    expect(store().notifications).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("stay quiet about a past session's when a new one starts", () => {
    bridge.show({ id: 1, app: "App", summary: "S", body: "" });
    bridge.forget();
    store().clearAll();
    expect(sent).toEqual([]);
  });
});

describe("what a page says it shows when it has the desktop again", () => {
  const show = (id: number) => bridge.show({ id, app: "App", summary: `S${id}`, body: "", hasDefault: true });
  const said = () => {
    sent = [];
    bridge.ready();
    return sent;
  };

  it("names what is in the bell, not what was removed, clicked or taken back", () => {
    for (const id of [1, 2, 3, 4]) show(id);
    bridge.takeKept([{ type: "notification", id: 5, app: "sh", summary: "K", body: "", number: 40, age: 1 }]);
    const item = (title: string) => store().notifications.filter((n) => n.title === title)[0];
    store().remove(item("App: S1").id);
    bridge.close(2);
    activateNotification(item("App: S3"));
    expect(said()).toEqual([{ type: "notifications_ready", shown: [4, 5] }]);
  });

  it("leaves the field out when the page shows none, also after a new session", () => {
    expect(said()).toEqual([{ type: "notifications_ready" }]);
    show(1);
    bridge.forget();
    expect(said()).toStrictEqual([{ type: "notifications_ready" }]);
  });
});

describe("a click on a notification", () => {
  const win = (id: string, appId: string, isVisible = true) => ({ id, appId, isVisible });
  let focusWindow: ReturnType<typeof vi.fn>;
  let showWindow: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    focusWindow = vi.fn();
    showWindow = vi.fn();
    useWindowStore.setState({ windows: [], focusWindow, showWindow } as never);
  });

  const click = () => activateNotification(store().notifications[0]);

  it("counts a window and its dialog as one window of the app", () => {
    useWindowStore.setState({
      windows: [win("w1", "linux:firefox", false), { ...win("w2", "linux:firefox"), parentId: "w1" }],
    } as never);
    bridge.show({ id: 4, app: "Firefox", summary: "Hi", body: "", hasDefault: true });
    click();
    expect(focusWindow).toHaveBeenCalledWith("w1");
  });

  it("runs the default action and raises the app's only window", () => {
    useWindowStore.setState({
      windows: [win("w1", "linux:firefox", false), win("w2", "linux:foot")],
    } as never);
    bridge.show({ id: 4, app: "Firefox", summary: "Hi", body: "", hasDefault: true });
    expect(store().notifications[0].source).toEqual({ kind: "linux", id: 4 });
    expect(click()).toBe(true);
    expect(sent).toEqual([{ type: "notification_action", id: 4, key: "default" }]);
    expect(focusWindow).toHaveBeenCalledWith("w1");
    expect(showWindow).toHaveBeenCalledWith("w1");
    const item = store().notifications[0];
    store().remove(item.id);
    expect(activateNotification(item)).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it("leaves focus alone with no window or several for the app", () => {
    bridge.show({ id: 1, app: "Firefox", summary: "A", body: "", hasDefault: true });
    click();
    expect(focusWindow).not.toHaveBeenCalled();
    useWindowStore.setState({
      windows: [win("w1", "linux:firefox"), win("w2", "linux:firefox")],
    } as never);
    bridge.show({ id: 2, app: "Firefox", summary: "B", body: "", hasDefault: true });
    click();
    expect(sent).toHaveLength(2);
    expect(focusWindow).not.toHaveBeenCalled();
  });

  it("is not offered for a notification without a default action", () => {
    bridge.show({ id: 1, app: "App", summary: "S", body: "" });
    expect(store().notifications[0].source).toBeUndefined();
    expect(click()).toBe(false);
    expect(sent).toEqual([]);
  });

  it("does nothing for an earlier session's notification", () => {
    bridge.show({ id: 1, app: "App", summary: "S", body: "", hasDefault: true });
    bridge.forget();
    expect(click()).toBe(true);
    expect(sent).toEqual([]);
  });
});

describe("an app stopped for memory", () => {
  it("leaves one warning naming it", () => {
    notifyAppStopped("Firefox");
    expect(store().notifications).toMatchObject([
      {
        title: "Firefox was stopped",
        body: "The machine ran out of memory. Your other apps and the desktop are still running.",
        level: "warning",
      },
    ]);
  });
});

describe("the notifications that waited for this page", () => {
  const NOW = 1_000_000;
  const waited = (id: number, number: number, age: number, summary = "S") => ({
    type: "notification" as const,
    ...{ id, app: "sh", summary, body: "", hasDefault: true, number, age },
  });

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    return () => vi.useRealTimers();
  });

  it("are in the bell unread at the time they were sent, with no toast, and the server is told", () => {
    bridge.takeKept([waited(1, 40, 25_000, "early"), waited(2, 41, 5_000, "late")]);
    expect(store().notifications).toMatchObject([
      { title: "sh: late", timestamp: NOW - 5_000, read: false },
      { title: "sh: early", timestamp: NOW - 25_000, read: false },
    ]);
    expect(store().toasts).toEqual([]);
    expect(sent).toEqual([{ type: "notifications_taken", numbers: [40, 41] }]);
  });

  it("run their default action on a click, and tell the app when they are removed", () => {
    bridge.takeKept([waited(1, 40, 2_000), waited(2, 41, 1_000)]);
    sent = [];
    const [second, first] = store().notifications;
    expect(activateNotification(first)).toBe(true);
    store().remove(second.id);
    expect(sent).toEqual([
      { type: "notification_action", id: 1, key: "default" },
      { type: "notification_closed", id: 2 },
    ]);
  });

  it("are skipped when the page has them, and confirmed again", () => {
    bridge.show({ id: 1, app: "sh", summary: "live", body: "", number: 40 });
    expect(sent).toEqual([{ type: "notifications_taken", numbers: [40] }]);
    bridge.takeKept([waited(1, 40, 9_000, "live")]);
    expect(store().notifications.map((n) => n.title)).toEqual(["sh: live"]);
    expect(sent[1]).toEqual({ type: "notifications_taken", numbers: [40] });
  });

  it("are skipped when the page had them before a reload, and also when they were removed since", () => {
    bridge.show({ id: 1, app: "sh", summary: "live", body: "", number: 40 });
    bridge.dispose();
    bridge = new LinuxNotifications((m) => sent.push(m));
    bridge.takeKept([waited(1, 40, 9_000)]);
    expect(store().notifications).toHaveLength(1);

    bridge.show({ id: 2, app: "sh", summary: "removed", body: "", number: 41 });
    store().clearAll();
    bridge.takeKept([waited(2, 41, 9_000)]);
    expect(store().notifications).toEqual([]);
  });

  it("replace the one of the same app that this page shows", () => {
    bridge.show({ id: 1, app: "sh", summary: "10%", body: "", number: 40 });
    sent = [];
    bridge.takeKept([waited(1, 42, 3_000, "done")]);
    expect(store().notifications.map((n) => n.title)).toEqual(["sh: done"]);
    expect(sent).toEqual([{ type: "notifications_taken", numbers: [42] }]);
  });

  it("have no click and no app to tell when their bus is gone", () => {
    const { id: _id, hasDefault: _hasDefault, ...late } = waited(1, 40, 3_000, "old bus");
    bridge.show({ id: 1, app: "sh", summary: "new bus", body: "", number: 41 });
    bridge.takeKept([late]);
    expect(store().notifications.map((n) => [n.title, "source" in n])).toEqual([
      ["sh: new bus", false],
      ["sh: old bus", false],
    ]);
    sent = [];
    store().remove(store().notifications[1].id);
    expect(sent).toEqual([]);
  });

  it("say that an app was stopped in the words of today", () => {
    bridge.takeKept([{ type: "app_stopped", app: "Firefox", number: 40, age: 60_000 }]);
    expect(store().notifications).toMatchObject([
      {
        title: "Firefox was stopped",
        body: "The machine ran out of memory. Your other apps and the desktop are still running.",
        level: "warning",
        timestamp: NOW - 60_000,
      },
    ]);
    expect(store().toasts).toEqual([]);
    bridge.stopped({ app: "GIMP", number: 41 });
    expect(store().notifications[0].title).toBe("GIMP was stopped");
    expect(store().toasts).toHaveLength(1);
    expect(sent.at(-1)).toEqual({ type: "notifications_taken", numbers: [41] });
  });
});
