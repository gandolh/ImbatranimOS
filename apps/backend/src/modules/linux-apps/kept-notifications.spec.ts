import type { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema";
import type { LocalIdentityService } from "../auth/ws-auth";
import { DesktopSessions, type DesktopPart } from "../desktop-sessions/desktop-sessions.service";
import { KeptNotifications } from "./kept-notifications";

const HOUR = 3_600_000;

type Item = { number: number; age: number } & Record<string, unknown>;

describe("the notifications that wait for a tab", () => {
  let desktops: DesktopSessions;
  let kept: KeptNotifications;
  /** Ends every desktop that no tab shows, as a password change does. */
  let signInsEnded: () => Promise<void>;
  /** What the sockets took, in order. */
  let took: { desktop: string; type: string; [key: string]: unknown }[];
  let open: Set<string>;
  let parts: Map<string, DesktopPart>;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
    signInsEnded = () => Promise.resolve();
    desktops = new DesktopSessions(
      { get: () => 24 } as unknown as ConfigService<Env, true>,
      { onSignInsEnded: (f: () => Promise<void>) => (signInsEnded = f) } as unknown as LocalIdentityService,
    );
    desktops.onModuleInit();
    took = [];
    open = new Set();
    parts = new Map();
    kept = new KeptNotifications((desktop, message) => {
      if (!open.has(desktop)) return false;
      took.push({ desktop, ...(message as { type: string }) });
      return true;
    });
    kept.follow(desktops);
  });
  afterEach(() => jest.useRealTimers());

  /** A tab takes the desktop's windows socket, as the gateway does it. */
  const connect = (id: string) => {
    const part: DesktopPart = parts.get(id) ?? {
      kind: "windows",
      end: () => {
        parts.delete(id);
        open.delete(id);
        desktops.gone(id, part);
      },
    };
    parts.set(id, part);
    open.add(id);
    desktops.shown(id, part);
    desktops.holdsWindows(id, part, `page-of-${id}`);
  };
  /** The socket closed, and the server knows it. */
  const leave = (id: string) => {
    open.delete(id);
    desktops.left(id, parts.get(id)!);
  };
  const said = (id: string, m: Record<string, unknown>) => kept.fromTab(id, m);
  const ready = (id: string) => said(id, { type: "notifications_ready" });
  const taken = (id: string, ...numbers: unknown[]) => said(id, { type: "notifications_taken", numbers });
  const note = (id: number, summary: string) => ({ type: "notification", id, app: "sh", summary, hasDefault: false });
  /** What a new tab gets when it says that it is ready. */
  const handed = (id: string): Item[] => {
    took = [];
    connect(id);
    ready(id);
    const list = took.filter((m) => m.type === "kept_notifications");
    expect(list.length).toBeLessThanOrEqual(1);
    return (list[0]?.items as Item[] | undefined) ?? [];
  };
  const texts = (items: Item[]) => items.map((i) => i.summary);

  it("are the newest fifty of a desktop whose tab went", () => {
    connect("one");
    leave("one");
    for (let i = 1; i <= 51; i++) kept.send("one", note(i, `n${i}`));
    const items = handed("one");
    expect(items).toHaveLength(50);
    expect([items[0].summary, items[49].summary]).toEqual(["n2", "n51"]);
  });

  it("say how long ago each was sent, and nothing about the time on this machine's clock", () => {
    connect("one");
    leave("one");
    kept.send("one", note(1, "early"));
    jest.advanceTimersByTime(20_000);
    kept.send("one", note(2, "late"));
    jest.advanceTimersByTime(5_000);
    expect(handed("one").map((i) => [i.summary, i.age])).toEqual([
      ["early", 25_000],
      ["late", 5_000],
    ]);
  });

  it("stay until the page has confirmed them, one by one", () => {
    connect("one");
    leave("one");
    kept.send("one", note(1, "a"));
    kept.send("one", note(2, "b"));
    const [a, b] = handed("one");
    taken("one", a.number);
    leave("one");
    expect(handed("one")).toEqual([expect.objectContaining({ summary: "b", number: b.number })]);
    taken("one", b.number, "2", null);
    leave("one");
    expect(handed("one")).toEqual([]);
  });

  it("hold what went to a ready page and was never confirmed", () => {
    connect("one");
    ready("one");
    kept.send("one", note(1, "into a dead socket"));
    const live = took.find((m) => m.type === "notification")!;
    expect(live).toMatchObject({ desktop: "one", id: 1, summary: "into a dead socket" });
    leave("one");
    expect(handed("one").map((i) => [i.summary, i.number])).toEqual([["into a dead socket", live.number]]);
  });

  it("are none for a page that never says it takes them: what its socket took is delivered, without a number", () => {
    connect("one");
    kept.send("one", note(1, "old page"));
    expect(took).toEqual([{ desktop: "one", ...note(1, "old page") }]);
    leave("one");
    kept.send("one", note(2, "nobody there"));
    connect("one");
    expect(took).toHaveLength(1);
    leave("one");
    expect(texts(handed("one"))).toEqual(["nobody there"]);
  });

  it("ask each page anew whether it takes them", () => {
    connect("one");
    ready("one");
    leave("one");
    connect("one");
    kept.send("one", note(1, "to an old page after a new one"));
    expect(took).toEqual([{ desktop: "one", ...note(1, "to an old page after a new one") }]);
    leave("one");
    expect(handed("one")).toEqual([]);
  });

  it("have one item for a notification that was replaced, with the time and the text of the last", () => {
    connect("one");
    leave("one");
    kept.send("one", note(1, "10%"));
    const first = handed("one")[0].number;
    leave("one");
    kept.send("one", note(2, "other"));
    jest.advanceTimersByTime(1_000);
    kept.send("one", note(1, "90%"));
    const items = handed("one");
    expect(items.map((i) => [i.summary, i.age])).toEqual([
      ["other", 1_000],
      ["90%", 0],
    ]);
    expect(items[1].number).not.toBe(first);
  });

  it("lose the one that its app closed", () => {
    connect("one");
    leave("one");
    kept.send("one", note(1, "closed"));
    kept.send("one", note(2, "stays"));
    kept.closed("one", 1);
    expect(texts(handed("one"))).toEqual(["stays"]);
  });

  it("outlive the bus that brought them, whose ids mean nothing on the next one", () => {
    connect("one");
    leave("one");
    kept.send("one", { ...note(1, "old bus"), hasDefault: true });
    kept.newBus("one");
    kept.send("one", note(1, "new bus"));
    kept.closed("one", 1);
    const [item, ...rest] = handed("one");
    expect(rest).toEqual([]);
    expect(item).toMatchObject({ summary: "old bus" });
    expect(item).not.toHaveProperty("id");
    expect(item).not.toHaveProperty("hasDefault");
  });

  it("hold what isn't an app's own, such as a stopped app, through every change of the bus's", () => {
    connect("one");
    leave("one");
    kept.send("one", { type: "app_stopped", app: "Firefox", reason: "memory" });
    kept.send("one", { type: "app_stopped", app: "GIMP", reason: "memory" });
    kept.closed("one", 1);
    kept.newBus("one");
    expect(handed("one").map((i) => [i.type, i.app])).toEqual([
      ["app_stopped", "Firefox"],
      ["app_stopped", "GIMP"],
    ]);
  });

  it("are each desktop's own, and no two have one number", () => {
    for (const id of ["one", "two"]) {
      connect(id);
      leave(id);
      kept.send(id, note(1, id));
    }
    const [one] = handed("one");
    const [two] = handed("two");
    expect([one.summary, two.summary]).toEqual(["one", "two"]);
    expect(one.number).not.toBe(two.number);
    taken("one", two.number);
    leave("two");
    expect(texts(handed("two"))).toEqual(["two"]);
  });

  it("end with their desktop at a log off, and what comes after it is kept for nobody", () => {
    connect("one");
    leave("one");
    kept.send("one", note(1, "before"));
    desktops.end("one");
    kept.send("one", { type: "app_stopped", app: "Firefox", reason: "memory" });
    expect(handed("one")).toEqual([]);
  });

  it("end after the 24 hours, counted again from each time the tab goes", () => {
    connect("one");
    leave("one");
    kept.send("one", note(1, "kept"));
    jest.advanceTimersByTime(23 * HOUR);
    expect(texts(handed("one"))).toEqual(["kept"]);
    jest.advanceTimersByTime(30 * HOUR);
    leave("one");
    jest.advanceTimersByTime(23 * HOUR);
    expect(texts(handed("one"))).toEqual(["kept"]);
    leave("one");
    jest.advanceTimersByTime(24 * HOUR);
    expect(handed("one")).toEqual([]);
  });

  it("end at a password change for a desktop that no tab shows, and not for one that is open", async () => {
    for (const id of ["open", "left"]) {
      connect(id);
      ready(id);
      kept.send(id, note(1, id));
    }
    leave("left");
    await signInsEnded();
    await new Promise((resolve) => setImmediate(resolve));
    expect(handed("left")).toEqual([]);
    leave("open");
    expect(texts(handed("open"))).toEqual(["open"]);
  });

  it("answer only for the messages that are theirs", () => {
    connect("one");
    expect([ready("one"), taken("one"), said("one", { type: "notifications_taken" })]).toEqual([true, true, true]);
    expect(said("one", { type: "notification_closed", id: 1 })).toBe(false);
    expect(said("nobody", { type: "notifications_ready" })).toBe(true);
  });
});
