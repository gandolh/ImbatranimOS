import type { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema";
import type { DbService } from "../../db/db.service";
import { makeLocalIdentity, makeTestDb } from "../identity/testing";
import { LOCAL_SESSION_COOKIE, type LocalIdentityService } from "../local-identity/local-identity.service";
import { DesktopLayouts } from "./desktop-layouts.service";
import { DesktopSessions, type DesktopPart } from "./desktop-sessions.service";

const SECOND = 1_000;
const HOUR = 3_600_000;
const START = Date.UTC(2026, 0, 5, 9);
const PASSWORD = "correct horse battery";

describe("DesktopLayouts", () => {
  let db: DbService;
  let identity: LocalIdentityService;
  let desktops: DesktopSessions;
  let layouts: DesktopLayouts;

  /** The server starts, on the database it has. */
  const boot = () => {
    desktops = new DesktopSessions({ get: () => 24 } as unknown as ConfigService<Env, true>, identity);
    desktops.onModuleInit();
    layouts = new DesktopLayouts(db, desktops);
    layouts.onApplicationBootstrap();
  };

  /** The page `tab` opens the desktop's windows socket. */
  const openSocket = (id: string, tab: string | null, kind: DesktopPart["kind"] = "windows"): DesktopPart => {
    const part: DesktopPart = { kind, end: () => desktops.gone(id, part) };
    desktops.shown(id, part);
    if (kind === "windows") desktops.holdsWindows(id, part, tab);
    return part;
  };

  /** A desktop with windows, whose tab closed a moment ago. */
  const leave = (id: string, layout = `windows of ${id}`) => {
    const part = openSocket(id, `page of ${id}`);
    expect(layouts.save(id, `page of ${id}`, layout, false)).toBe(true);
    desktops.left(id, part);
    return part;
  };

  beforeEach(() => {
    db = makeTestDb();
    identity = makeLocalIdentity(db);
    jest.useFakeTimers({ now: START, doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
    boot();
  });

  afterEach(() => {
    jest.useRealTimers();
    db.db.close();
  });

  it("gives each new tab the desktop that was left last of those that wait, then none", () => {
    leave("morning");
    jest.advanceTimersByTime(HOUR);
    leave("noon");
    expect(layouts.takeLeft("page 1")).toEqual({ id: "noon", layout: "windows of noon" });
    expect(layouts.takeLeft("page 2")).toEqual({ id: "morning", layout: "windows of morning" });
    expect(layouts.takeLeft("page 3")).toBeNull();
  });

  it("gives no desktop whose windows a tab shows, and one where only a shell's connection is left", () => {
    const windows = openSocket("one", "page 1");
    openSocket("one", null, "shell");
    layouts.save("one", "page 1", "a", false);
    jest.advanceTimersByTime(5 * HOUR);
    expect(layouts.takeLeft("page 2")).toBeNull();
    desktops.left("one", windows);
    expect(layouts.takeLeft("page 2")).toEqual({ id: "one", layout: "a" });
  });

  it("counts a tab without a windows socket as there for 90 seconds after each write, so a crash leaves it then", () => {
    layouts.save("one", "page 1", "a", false);
    jest.advanceTimersByTime(60 * SECOND);
    layouts.save("one", "page 1", "a", false);
    jest.advanceTimersByTime(90 * SECOND - 1);
    expect(layouts.takeLeft("page 2")).toBeNull();
    jest.advanceTimersByTime(1);
    expect(layouts.takeLeft("page 2")).toEqual({ id: "one", layout: "a" });
  });

  it("lets such a tab go at once when it says that it is going, also after its socket went", () => {
    layouts.save("one", "page 1", "a", false);
    layouts.save("one", "page 1", "b", true);
    expect(layouts.takeLeft("page 2")).toEqual({ id: "one", layout: "b" });

    leave("two");
    layouts.save("two", "page of two", "c", true);
    expect(layouts.takeLeft("page 3")).toEqual({ id: "two", layout: "c" });
  });

  it("keeps a desktop for the tab that took it until that tab's socket is up, 90 seconds at most", () => {
    leave("one");
    layouts.takeLeft("page 2");
    jest.advanceTimersByTime(90 * SECOND - 1);
    expect(layouts.takeLeft("page 3")).toBeNull();
    openSocket("one", "page 2");
    jest.advanceTimersByTime(HOUR);
    expect(layouts.takeLeft("page 3")).toBeNull();
  });

  it("takes the windows from the page that has the desktop alone", () => {
    leave("one");
    layouts.takeLeft("page 2");
    expect(layouts.save("one", "page of one", "an older arrangement", false)).toBe(false);
    openSocket("one", "page 2");
    expect(layouts.save("one", "page 2", "the phone's", false)).toBe(true);
    expect(layouts.save("one", "page of one", "an older arrangement", false)).toBe(false);
    expect(layouts.save("one", "page of one", null, true)).toBe(false);
    desktops.end("one");

    layouts.save("two", "page 1", "a", false);
    expect(layouts.save("two", "its duplicate", "b", false)).toBe(false);
    jest.advanceTimersByTime(90 * SECOND);
    expect(layouts.save("two", "its duplicate", "b", true)).toBe(true);
    expect(layouts.takeLeft("page 3")).toEqual({ id: "two", layout: "b" });
  });

  it("goes on with the page a reload made, by its socket", () => {
    const before = openSocket("one", "page 1");
    layouts.save("one", "page 1", "a", false);
    desktops.left("one", before);
    openSocket("one", "page 1 again");
    expect(layouts.save("one", "page 1 again", "b", false)).toBe(true);
  });

  it("has nothing to give of a desktop where everything was closed", () => {
    const part = openSocket("one", "page 1");
    layouts.save("one", "page 1", "a", false);
    expect(layouts.save("one", "page 1", null, false)).toBe(true);
    desktops.left("one", part);
    expect(layouts.takeLeft("page 2")).toBeNull();
  });

  it("forgets a desktop at a log off, and one that made room for another", () => {
    leave("one");
    desktops.end("one");
    expect(layouts.takeLeft("page 2")).toBeNull();

    leave("two");
    jest.advanceTimersByTime(HOUR);
    expect(desktops.makeRoom("windows", null)).toBe(true);
    expect(layouts.takeLeft("page 2")).toBeNull();
  });

  it("forgets the left desktops at a password change, and keeps the one whose tab made it", async () => {
    await identity.setUp({ username: "owner", password: PASSWORD });
    const mine = `${LOCAL_SESSION_COOKIE}=${(await identity.signIn(PASSWORD, "127.0.0.1")).token}`;
    leave("left");
    const open = openSocket("open", "page 2");
    layouts.save("open", "page 2", "a", false);
    await identity.changePassword(PASSWORD, "another long password", mine, "127.0.0.1");
    await new Promise((resolve) => setImmediate(resolve));
    desktops.left("open", open);
    expect(layouts.takeLeft("page 3")).toEqual({ id: "open", layout: "a" });
    expect(layouts.takeLeft("page 4")).toBeNull();
  });

  it("keeps a left desktop for 24 hours", () => {
    leave("one");
    jest.advanceTimersByTime(24 * HOUR);
    expect(layouts.takeLeft("page 2")).toBeNull();
    leave("two");
    jest.advanceTimersByTime(24 * HOUR - 1);
    expect(layouts.takeLeft("page 2")?.id).toBe("two");
  });

  it("knows what the windows of an open and of a left desktop keep, until the left one is gone", () => {
    openSocket("open", "page 1");
    layouts.save("open", "page 1", "note aaa", false);
    leave("left", "note bbb");
    const known = () => ["aaa", "bbb", "ccc"].filter((text) => layouts.names(text));
    expect(known()).toEqual(["aaa", "bbb"]);
    jest.advanceTimersByTime(24 * HOUR);
    expect(known()).toEqual(["aaa"]);
    layouts.ended("open");
    expect(known()).toEqual([]);
  });

  it("outlives the server, and gives the tabs that were open 90 seconds to come back", () => {
    leave("left");
    openSocket("open", "page 2");
    layouts.save("open", "page 2", "a", false);
    boot();
    expect(layouts.takeLeft("page 3")?.id).toBe("left");
    openSocket("left", "page 3");
    expect(layouts.takeLeft("page 4")).toBeNull();
    jest.advanceTimersByTime(90 * SECOND);
    expect(layouts.takeLeft("page 4")?.id).toBe("open");
  });

  it("counts a tab as there for 90 seconds when the server closed its socket, and says nothing to a closed database", () => {
    const part = openSocket("one", "page 1");
    layouts.save("one", "page 1", "a", false);
    desktops.gone("one", part);
    expect(layouts.takeLeft("page 2")).toBeNull();
    jest.advanceTimersByTime(90 * SECOND);
    expect(layouts.takeLeft("page 2")?.id).toBe("one");

    const other = openSocket("one", "page 2");
    db.db.close();
    desktops.gone("one", other);
    expect(desktops.windowsTab("one")).toBeUndefined();
  });
});
