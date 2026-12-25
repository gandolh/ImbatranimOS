import type { ConfigService } from "@nestjs/config";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

import type { Env } from "../../config/env.schema";
import { DbService } from "../../db/db.service";
import { AuthenticationError } from "../identity/identity.types";
import { makeLocalIdentity, makeTestDb } from "../identity/testing";
import { LOCAL_SESSION_COOKIE, LocalIdentityService } from "./local-identity.service";

const RIGHT = "correct horse battery";
const HOME = "192.0.2.1";

/** The checks that run now, oldest first. Each ends when the test releases it. */
let running: { password: string; release: () => void }[];
let checked: string[];

jest.mock("./password", () => ({
  hashPassword: (password: string) => Promise.resolve(`hash of ${password}`),
  verifyPassword: (password: string, stored: string) =>
    new Promise<boolean>((resolve) => {
      checked.push(password);
      const check = {
        password,
        release: () => {
          running = running.filter((other) => other !== check);
          resolve(stored === `hash of ${password}`);
        },
      };
      running.push(check);
    }),
}));

const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Lets every check end, one after the other, until none runs. */
async function releaseAll(): Promise<void> {
  for (await settle(); running.length > 0; await settle()) running[0].release();
}

/** How a try ended: "in", "wrong", or the milliseconds it was told to wait. */
type End = "in" | "wrong" | number;
const endOf = (attempt: Promise<unknown>): Promise<End> =>
  attempt.then(
    () => "in",
    (err: Error & { retryAfterMs?: number }) => {
      if (err.name === "AuthenticationError") return "wrong";
      if (err.name === "ThrottledError") return Number(err.retryAfterMs);
      throw err;
    },
  );

describe("LocalIdentityService: tries at the owner's password", () => {
  let db: DbService;
  let local: LocalIdentityService;
  let clock: number;

  const signIn = (password: string, from = HOME) => endOf(local.signIn(password, from));
  const change = (current: string, next = "a brand new passphrase", from = HOME) =>
    endOf(local.changePassword(current, next, undefined, from));
  /** Tries sent one after the other, each answered before the next. */
  async function inTurn(tries: (() => Promise<End>)[]): Promise<End[]> {
    const ends: End[] = [];
    for (const attempt of tries) {
      const end = attempt();
      await releaseAll();
      ends.push(await end);
    }
    return ends;
  }

  beforeEach(async () => {
    running = [];
    checked = [];
    clock = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => clock);
    db = makeTestDb();
    local = makeLocalIdentity(db);
    await local.setUp({ username: "Ana", password: RIGHT });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    db.db.close();
  });

  it("checks six of 60 wrong passwords sent together and turns the others away", async () => {
    const tries = Array.from({ length: 60 }, (_, i) => signIn(`guess ${i}`));
    await releaseAll();
    const ends = await Promise.all(tries);

    expect(checked).toEqual(["guess 0", "guess 1", "guess 2", "guess 3", "guess 4", "guess 5"]);
    expect(ends.filter((end) => end === "wrong")).toHaveLength(6);
    expect(ends.filter((end) => end === 1000)).toHaveLength(54);
    // The sixth wrong one began the wait, and the right password works once it is over.
    expect(await inTurn([() => signIn(RIGHT)])).toEqual([1000]);
    clock += 1000;
    expect(await inTurn([() => signIn(RIGHT)])).toEqual(["in"]);
  });

  it("lets the right password in that came in the same moment as two wrong ones, and forgets those", async () => {
    const tries = [signIn("a slip"), signIn("another slip"), signIn(RIGHT)];
    const order: string[] = [];
    for (await settle(); running.length > 0; await settle()) {
      expect(running).toHaveLength(1);
      order.push(running[0].password);
      running[0].release();
    }
    expect(order).toEqual(["a slip", "another slip", RIGHT]);
    expect(await Promise.all(tries)).toEqual(["wrong", "wrong", "in"]);

    // Five free tries again, and the sixth begins the wait.
    const wrong = () => signIn("a slip");
    expect(await inTurn([wrong, wrong, wrong, wrong, wrong, wrong, wrong])).toEqual([
      ...Array<End>(6).fill("wrong"),
      1000,
    ]);
  });

  it("counts a wrong current password with the wrong sign-ins of its address", async () => {
    const wrong = [
      ...Array<() => Promise<End>>(3).fill(() => signIn("a slip")),
      ...Array<() => Promise<End>>(3).fill(() => change("a slip")),
    ];
    expect(await inTurn(wrong)).toEqual(Array<End>(6).fill("wrong"));
    expect(await inTurn([() => change(RIGHT), () => signIn(RIGHT)])).toEqual([1000, 1000]);
    // Another address has a count of its own.
    expect(await inTurn([() => signIn(RIGHT, "192.0.2.2")])).toEqual(["in"]);

    clock += 1000;
    expect(await inTurn([() => change(RIGHT), () => signIn(RIGHT)])).toEqual(["in", "wrong"]);
  });

  it("clears the count when the current password was right", async () => {
    const wrong = () => signIn("a slip");
    const ends = await inTurn([
      ...Array<() => Promise<End>>(5).fill(wrong),
      () => change(RIGHT),
      ...Array<() => Promise<End>>(6).fill(wrong),
      wrong,
    ]);
    expect(ends).toEqual([...Array<End>(5).fill("wrong"), "in", ...Array<End>(6).fill("wrong"), 1000]);
  });

  it("checks a try that waited against the password of the moment its turn comes", async () => {
    const first = signIn("a slip");
    const waited = signIn("a brand new passphrase");
    const changed = change(RIGHT, "a brand new passphrase", "192.0.2.2");
    await settle();
    for (const check of running) if (check.password === RIGHT) check.release();
    expect(await changed).toBe("in");
    await releaseAll();
    expect(await Promise.all([first, waited])).toEqual(["wrong", "in"]);
  });

  it("checks 60 wrong current passwords sent together in the same way", async () => {
    const tries = Array.from({ length: 60 }, (_, i) => change(`guess ${i}`));
    await releaseAll();
    const ends = await Promise.all(tries);
    expect(checked).toHaveLength(6);
    expect(ends.filter((end) => end === 1000)).toHaveLength(54);
  });

  it("counts the addresses of one IPv6 connection together, and an IPv4 address in both ways to write it", async () => {
    const wrong = (from: string) => () => signIn("a slip", from);
    const connection = Array.from({ length: 7 }, (_, i) => wrong(`2001:db8:1:2::${i + 1}`));
    expect(await inTurn(connection)).toEqual([...Array<End>(6).fill("wrong"), 1000]);
    expect(await inTurn([wrong("2001:db8:1:3::1")])).toEqual(["wrong"]);

    const ipv4 = Array.from({ length: 7 }, (_, i) => wrong(i % 2 === 0 ? HOME : `::ffff:${HOME}`));
    expect(await inTurn(ipv4)).toEqual([...Array<End>(6).fill("wrong"), 1000]);
  });

  const NEXT = "a brand new passphrase";
  const ELSEWHERE = "192.0.2.2";
  const sessions = () => db.db.prepare("SELECT count(*) FROM local_session").pluck().get();
  /** The cookie of a new session. */
  async function signedIn(from: string): Promise<string> {
    const opened = local.signIn(RIGHT, from);
    await releaseAll();
    return `${LOCAL_SESSION_COOKIE}=${(await opened).token}`;
  }

  /** Runs `test` on a database in a file, with a restore of a backup whose password is NEXT. */
  async function withBackup(test: (restore: () => void) => Promise<void>): Promise<void> {
    const folder = mkdtempSync(join(tmpdir(), "local-identity-"));
    const inFile = async (name: string, password: string) => {
      const config = { get: (key: string) => (key === "DB_PATH" ? join(folder, name) : undefined) };
      const opened = new DbService(config as unknown as ConfigService<Env, true>);
      opened.onModuleInit();
      await makeLocalIdentity(opened).setUp({ username: "Ana", password });
      return opened;
    };
    try {
      const backup = await inFile("backup", NEXT);
      backup.snapshotTo(join(folder, "snapshot"));
      backup.db.close();
      db.db.close();
      db = await inFile("live", RIGHT);
      local = makeLocalIdentity(db);
      await test(() => {
        db.replaceWith(join(folder, "snapshot"));
        local.revokeAll();
      });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }

  describe("a session belongs to the password that is stored when it opens", () => {
    /** A right password whose check is held, and what lets it end. */
    async function heldSignIn(): Promise<() => Promise<End>> {
      const attempt = signIn(RIGHT, ELSEWHERE);
      await settle();
      const [check] = running;
      expect(running).toEqual([expect.objectContaining({ password: RIGHT })]);
      return () => {
        check.release();
        return attempt;
      };
    }

    it("with a password change, and counts nothing as wrong", async () => {
      const cookie = await signedIn(HOME);
      const letGo = await heldSignIn();
      const changed = local.changePassword(RIGHT, NEXT, cookie, HOME);
      await settle();
      running[1].release();
      await changed;

      expect(await letGo()).toBe("wrong");
      expect(sessions()).toBe(1);
      await expect(local.authenticate(cookie)).resolves.toMatchObject({ username: "Ana" });
      const wrong = Array<() => Promise<End>>(7).fill(() => signIn("a slip", ELSEWHERE));
      expect(await inTurn(wrong)).toEqual([...Array<End>(6).fill("wrong"), 1000]);
    });

    it("with a restored database", () =>
      withBackup(async (restore) => {
        const letGo = await heldSignIn();
        restore();
        expect(await letGo()).toBe("wrong");
        expect(sessions()).toBe(0);
        expect(await inTurn([() => signIn(NEXT)])).toEqual(["in"]);
        expect(sessions()).toBe(1);
      }));
  });

  describe("a password change belongs to the password it was checked against", () => {
    const LATER = "a passphrase that comes second";

    it("with another change, and counts nothing as wrong", async () => {
      const [first, second] = [await signedIn(HOME), await signedIn(ELSEWHERE)];
      const changes = [
        local.changePassword(RIGHT, NEXT, first, HOME),
        local.changePassword(RIGHT, LATER, second, ELSEWHERE),
      ];
      const ends = Promise.allSettled(changes);
      await settle();
      expect(running.map((check) => check.password)).toEqual([RIGHT, RIGHT]);
      await releaseAll();

      expect(await ends).toEqual([
        { status: "fulfilled", value: undefined },
        { status: "rejected", reason: new AuthenticationError("The current password is not right") },
      ]);
      expect(sessions()).toBe(1);
      await expect(local.authenticate(first)).resolves.toMatchObject({ username: "Ana" });
      const wrong = Array<() => Promise<End>>(7).fill(() => signIn(LATER, ELSEWHERE));
      expect(await inTurn([...wrong, () => signIn(NEXT)])).toEqual([...Array<End>(6).fill("wrong"), 1000, "in"]);
    });

    it("with another change, when both checks end in the same moment", async () => {
      const both = [change(RIGHT, NEXT), change(RIGHT, LATER, ELSEWHERE)];
      await settle();
      for (const check of [...running]) check.release();

      expect(await Promise.all(both)).toEqual(["in", "wrong"]);
      expect(await inTurn([() => signIn(LATER), () => signIn(NEXT)])).toEqual(["wrong", "in"]);
    });

    it("with a restored database", () =>
      withBackup(async (restore) => {
        const cookie = await signedIn(HOME);
        const late = endOf(local.changePassword(RIGHT, LATER, cookie, HOME));
        await settle();
        restore();
        await releaseAll();

        expect(await late).toBe("wrong");
        expect(sessions()).toBe(0);
        expect(await inTurn([() => signIn(LATER), () => signIn(NEXT)])).toEqual(["wrong", "in"]);
      }));

    it("and keeps the old password when the other sessions can't end", async () => {
      const cookie = await signedIn(HOME);
      await signedIn(ELSEWHERE);
      db.db.exec(
        "CREATE TRIGGER stuck BEFORE DELETE ON local_session BEGIN SELECT RAISE(ABORT, 'injected: a session stays'); END",
      );
      const reason = local.changePassword(RIGHT, NEXT, cookie, HOME).catch((err: Error) => err.message);
      await releaseAll();
      expect(await reason).toContain("injected");

      expect(await inTurn([() => signIn(NEXT), () => signIn(RIGHT)])).toEqual(["wrong", "in"]);
    });
  });

  describe("behind a proxy that names the visitor's address", () => {
    /** Made-up addresses that nobody signed in from. */
    const elsewhere = (n: number) => `198.51.100.${n}`;

    beforeEach(() => {
      const config = { get: (key: string) => key === "TRUST_PROXY" || undefined };
      local = new LocalIdentityService(db, config as unknown as ConfigService<Env, true>);
      // SETUP_TOKEN is unset; the owner of the outer beforeEach is in the database.
      local.onModuleInit();
    });

    it("counts wrong passwords from ten addresses like ten from one", async () => {
      const tries = Array.from({ length: 10 }, (_, i) => () => signIn("a slip", elsewhere(i)));
      expect(await inTurn(tries)).toEqual([...Array<End>(6).fill("wrong"), ...Array<End>(4).fill(1000)]);
      clock += 1000;
      const more = [11, 12].map((n) => () => signIn("a slip", elsewhere(n)));
      expect(await inTurn(more)).toEqual(["wrong", 2000]);
    });

    it("checks six of 60 wrong passwords sent together from 60 addresses", async () => {
      const tries = Array.from({ length: 60 }, (_, i) => signIn(`guess ${i}`, elsewhere(i)));
      await releaseAll();
      const ends = await Promise.all(tries);
      expect(checked).toHaveLength(6);
      expect(ends.filter((end) => end === 1000)).toHaveLength(54);
    });

    it("checks a known address at once while others wait, and counts its wrong passwords apart", async () => {
      expect(await inTurn([() => signIn(RIGHT)])).toEqual(["in"]);
      const others = Array.from({ length: 60 }, (_, i) => signIn(`guess ${i}`, elsewhere(i)));
      const known = signIn(RIGHT);
      await settle();
      expect(running.map((check) => check.password)).toEqual(["guess 0", RIGHT]);
      running[1].release();
      expect(await known).toBe("in");
      await releaseAll();
      await Promise.all(others);
      expect(await inTurn([() => signIn(RIGHT, elsewhere(1)), () => signIn(RIGHT)])).toEqual([1000, "in"]);

      // A guesser at that address waits as anywhere else.
      const wrong = Array<() => Promise<End>>(7).fill(() => signIn("a slip"));
      expect(await inTurn(wrong)).toEqual([...Array<End>(6).fill("wrong"), 1000]);
    });

    it("knows an address by the right current password of a change, and by no wrong one", async () => {
      const next = "a brand new passphrase";
      const others = Array<() => Promise<End>>(6).fill(() => signIn("a slip", elsewhere(1)));
      expect(await inTurn([() => change("a slip"), () => change(RIGHT, next), ...others])).toEqual([
        "wrong",
        "in",
        ...Array<End>(6).fill("wrong"),
      ]);
      expect(await inTurn([() => signIn(next), () => signIn(next, elsewhere(2))])).toEqual(["in", 1000]);
    });

    /** Six wrong ones, after which every address without a count of its own waits. */
    const strangers = Array<() => Promise<End>>(6).fill(() => signIn("a slip", elsewhere(9)));
    const allWrong = Array<End>(6).fill("wrong");

    it("knows only the address that made a change after it", async () => {
      expect(await inTurn([1, 2].map((n) => () => signIn(RIGHT, elsewhere(n))))).toEqual(["in", "in"]);
      const both = [change(RIGHT, NEXT), change(RIGHT, "a passphrase that comes second", elsewhere(1))];
      await settle();
      for (const check of [...running]) check.release();
      expect(await Promise.all(both)).toEqual(["in", "wrong"]);

      const after = [HOME, elsewhere(1), elsewhere(2)].map((from) => () => signIn(NEXT, from));
      expect(await inTurn([...strangers, ...after])).toEqual([...allWrong, "in", 1000, 1000]);
    });

    it("knows no address after a restore", async () => {
      expect(await inTurn([() => signIn(RIGHT)])).toEqual(["in"]);
      local.revokeAll();
      expect(await inTurn([...strangers, () => signIn(RIGHT)])).toEqual([...allWrong, 1000]);
    });

    it("knows the same addresses as before when the new password is too short", async () => {
      expect(await inTurn([() => signIn(RIGHT)])).toEqual(["in"]);
      const tooShort = local.changePassword(RIGHT, "short", undefined, elsewhere(1));
      const reason = tooShort.catch((err: Error) => err.message);
      await releaseAll();
      expect(await reason).toBe("Use at least 10 characters");
      const after = [HOME, elsewhere(1)].map((from) => () => signIn(RIGHT, from));
      expect(await inTurn([...strangers, ...after])).toEqual([...allWrong, "in", 1000]);
    });

    it("knows an address by the password that is stored then", async () => {
      const next = "a brand new passphrase";
      expect(await inTurn([() => signIn(RIGHT)])).toEqual(["in"]);
      const late = signIn(RIGHT, elsewhere(1));
      await settle();
      const changed = change(RIGHT, next);
      await settle();
      running[1].release();
      expect(await changed).toBe("in");
      running[0].release();
      expect(await late).toBe("wrong");
      const others = Array<() => Promise<End>>(6).fill(() => signIn("a slip", elsewhere(2)));
      expect(await inTurn([...others, () => signIn(next, elsewhere(1))])).toEqual([
        ...Array<End>(6).fill("wrong"),
        1000,
      ]);
    });

    it("lets the right password in at a new place once the wait of all others is over", async () => {
      const others = Array<() => Promise<End>>(6).fill(() => signIn("a slip", elsewhere(1)));
      expect(await inTurn([...others, () => signIn(RIGHT)])).toEqual([...Array<End>(6).fill("wrong"), 1000]);
      clock += 1000;
      expect(await inTurn([() => signIn(RIGHT), ...others, () => signIn("a slip", elsewhere(2))])).toEqual([
        "in",
        ...Array<End>(6).fill("wrong"),
        1000,
      ]);
      expect(await inTurn([() => signIn(RIGHT)])).toEqual(["in"]);
    });
  });
});
