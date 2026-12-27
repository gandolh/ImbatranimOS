import type { ConfigService } from "@nestjs/config";
import type { Env } from "../../config/env.schema";
import type { DbService } from "../../db/db.service";
import { makeLocalIdentity, makeTestDb } from "../identity/testing";
import { LOCAL_SESSION_COOKIE, type LocalIdentityService } from "../local-identity/local-identity.service";
import { DesktopSessions, type DesktopPart } from "./desktop-sessions.service";

const HOUR = 3_600_000;
const PASSWORD = "correct horse battery";

describe("DesktopSessions", () => {
  let db: DbService;
  let identity: LocalIdentityService;
  let desktops: DesktopSessions;
  /** What happened to the parts, in order. */
  let log: string[];

  const start = (hours: number) => {
    log = [];
    desktops = new DesktopSessions({ get: () => hours } as unknown as ConfigService<Env, true>, identity);
    desktops.onModuleInit();
  };

  /** A part of a desktop that a tab shows. */
  const show = (id: string, kind: DesktopPart["kind"]): DesktopPart => {
    const part: DesktopPart = {
      kind,
      end: () => {
        log.push(`${id} ${kind} ended`);
        desktops.gone(id, part);
      },
      ...(kind === "windows" ? { freeze: () => log.push(`${id} froze`) } : {}),
    };
    desktops.shown(id, part);
    return part;
  };

  beforeEach(() => {
    db = makeTestDb();
    identity = makeLocalIdentity(db);
    jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask", "setImmediate"] });
    start(24);
  });

  afterEach(() => {
    jest.useRealTimers();
    db.db.close();
  });

  it("keeps a left desktop for 24 hours, counted again from each time its tab goes", () => {
    const windows = show("one", "windows");
    const shell = show("one", "shell");
    desktops.left("one", windows);
    desktops.left("one", shell);
    jest.advanceTimersByTime(23 * HOUR);
    desktops.shown("one", windows);
    desktops.shown("one", shell);
    jest.advanceTimersByTime(48 * HOUR);
    expect(log).toEqual(["one froze"]);

    desktops.left("one", windows);
    desktops.left("one", shell);
    jest.advanceTimersByTime(24 * HOUR - 1);
    expect(log).toEqual(["one froze", "one froze"]);
    jest.advanceTimersByTime(1);
    expect(log.slice(2)).toEqual(["one windows ended", "one shell ended"]);
  });

  it("freezes the windows alone, 30 seconds after the tab went, and not when it is back before", () => {
    const windows = show("one", "windows");
    const shell = show("one", "shell");
    desktops.left("one", windows);
    desktops.left("one", shell);
    jest.advanceTimersByTime(29_999);
    desktops.shown("one", windows);
    jest.advanceTimersByTime(60_000);
    expect(log).toEqual([]);
    desktops.left("one", windows);
    jest.advanceTimersByTime(29_999);
    expect(log).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(log).toEqual(["one froze"]);
  });

  it("with 0 hours ends each part 30 seconds after its own socket went, and freezes nothing", () => {
    start(0);
    const windows = show("one", "windows");
    const shell = show("one", "shell");
    desktops.left("one", shell);
    jest.advanceTimersByTime(10_000);
    desktops.left("one", windows);
    jest.advanceTimersByTime(19_999);
    expect(log).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(log).toEqual(["one shell ended"]);
    jest.advanceTimersByTime(9_999);
    expect(log).toEqual(["one shell ended"]);
    jest.advanceTimersByTime(1);
    expect(log).toEqual(["one shell ended", "one windows ended"]);
  });

  it("ends one desktop when it is told to, whether a tab shows it or not", () => {
    show("open", "windows");
    desktops.left("left", show("left", "shell"));
    show("other", "shell");
    desktops.end("open");
    desktops.end("left");
    desktops.end("never was");
    jest.advanceTimersByTime(48 * HOUR);
    expect(log).toEqual(["open windows ended", "left shell ended"]);
  });

  describe("on a full machine", () => {
    const leaveInTurn = (...ids: string[]) => {
      for (const id of ids) {
        desktops.left(id, show(id, "windows"));
        jest.advanceTimersByTime(60_000);
      }
      log = [];
    };

    it("ends the desktop left the longest ago, one at a time, until none but open ones are there", () => {
      show("open", "windows");
      leaveInTurn("first", "second");
      expect(desktops.makeRoom("windows", "new")).toBe(true);
      expect(log).toEqual(["first windows ended"]);
      expect(desktops.makeRoom("windows", "new")).toBe(true);
      expect(desktops.makeRoom("windows", "new")).toBe(false);
      expect(log).toEqual(["first windows ended", "second windows ended"]);
    });

    it("counts a desktop as open while a tab shows any part of it", () => {
      leaveInTurn("first");
      show("first", "shell");
      expect(desktops.makeRoom("windows", "new")).toBe(false);
      expect(log).toEqual([]);
    });

    it("spares the desktop that asks, and one whose end would free nothing", () => {
      leaveInTurn("asks", "windows only");
      desktops.left("shell", show("shell", "shell"));
      jest.advanceTimersByTime(60_000);
      log = [];
      expect(desktops.makeRoom("shell", "asks")).toBe(true);
      expect(log).toEqual(["shell shell ended"]);
    });

    it("spares a desktop left less than 30 seconds ago, which may be a reload", () => {
      desktops.left("one", show("one", "windows"));
      jest.advanceTimersByTime(29_999);
      expect(desktops.makeRoom("windows", "new")).toBe(false);
      jest.advanceTimersByTime(1);
      expect(desktops.makeRoom("windows", "new")).toBe(true);
    });
  });

  describe("when sign-ins end", () => {
    const signIn = async () => `${LOCAL_SESSION_COOKIE}=${(await identity.signIn(PASSWORD, "127.0.0.1")).token}`;
    /** Two desktops open on two sign-ins, and a third nobody shows; as in the gateways, a check closes sockets. */
    const three = async () => {
      jest.useRealTimers();
      await identity.setUp({ username: "owner", password: PASSWORD });
      const [mine, theirs] = [await signIn(), await signIn()];
      const open = [
        { id: "mine", cookie: mine, part: show("mine", "windows") },
        { id: "theirs", cookie: theirs, part: show("theirs", "windows") },
      ];
      desktops.left("left", show("left", "shell"));
      desktops.addSignInCheck(async () => {
        for (const { id, cookie, part } of open) {
          await identity.authenticate(cookie).catch(() => desktops.left(id, part));
        }
      });
      return { mine, theirs };
    };
    const settled = () => new Promise((r) => setTimeout(r, 20));

    it("a password change ends every desktop but the ones open on the sign-in that made it", async () => {
      const { mine } = await three();
      await identity.changePassword(PASSWORD, "another long password", mine, "127.0.0.1");
      await settled();
      expect(log.sort()).toEqual(["left shell ended", "theirs windows ended"]);
    }, 20_000);

    it("a restore ends every desktop", async () => {
      await three();
      identity.revokeAll();
      await settled();
      expect(log.sort()).toEqual(["left shell ended", "mine windows ended", "theirs windows ended"]);
    }, 20_000);

    it("a wrong password and a sign-out end none", async () => {
      const { mine, theirs } = await three();
      await expect(
        identity.changePassword("not the password", "another long one", mine, "127.0.0.1"),
      ).rejects.toThrow();
      identity.signOut(theirs);
      await settled();
      expect(log).toEqual([]);
    }, 20_000);
  });
});
