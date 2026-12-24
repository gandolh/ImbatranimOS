import { SignInThrottle } from "./throttle";

/** A check that ends when the test says how. */
function heldCheck() {
  let end!: (ok: boolean) => void;
  let fail!: (err: Error) => void;
  const result = new Promise<boolean>((resolve, reject) => {
    end = resolve;
    fail = reject;
  });
  const check = jest.fn(() => result);
  return { check, end, fail, started: () => check.mock.calls.length > 0 };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("SignInThrottle", () => {
  it("lets five misses through, then doubles the wait from one second", () => {
    const t = new SignInThrottle();
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) t.fail("ip", now);
    expect(t.waitFor("ip", now)).toBe(0);
    t.fail("ip", now);
    expect(t.waitFor("ip", now)).toBe(1000);
    t.fail("ip", now);
    expect(t.waitFor("ip", now)).toBe(2000);
  });

  it("caps the wait, keeps addresses apart, and forgets on success", () => {
    const t = new SignInThrottle(0, 5000);
    for (let i = 0; i < 20; i++) t.fail("a", 0);
    expect(t.waitFor("a", 0)).toBe(5000);
    expect(t.waitFor("b", 0)).toBe(0);
    t.succeed("a");
    expect(t.waitFor("a", 0)).toBe(0);
  });
});

describe("SignInThrottle.attempt", () => {
  let clock: number;

  beforeEach(() => {
    clock = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => clock);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("lets five tries wait at an address and turns the next one away unchecked", async () => {
    const t = new SignInThrottle();
    const held = Array.from({ length: 7 }, heldCheck);
    const first = held.slice(0, 6).map(({ check }) => t.attempt("ip", check));
    await expect(t.attempt("ip", held[6].check)).rejects.toMatchObject({ name: "ThrottledError", retryAfterMs: 1000 });
    expect(held.map((h) => h.started())).toEqual([true, false, false, false, false, false, false]);

    // The first ends, so one place is free, and no second one.
    held[0].end(true);
    await expect(first[0]).resolves.toBe(true);
    const again = t.attempt("ip", held[6].check);
    await expect(t.attempt("ip", heldCheck().check)).rejects.toMatchObject({ retryAfterMs: 1000 });
    for (const h of held.slice(1)) h.end(true);
    await expect(Promise.all([...first, again])).resolves.toEqual(Array(7).fill(true));
  });

  it("runs two checks at once, whatever the addresses, and starts the others in their order", async () => {
    const t = new SignInThrottle();
    const held = Array.from({ length: 4 }, heldCheck);
    const tries = held.map(({ check }, i) => t.attempt(`ip ${i}`, check));
    const started = async () => {
      await settle();
      return held.map((h) => h.started());
    };
    expect(await started()).toEqual([true, true, false, false]);
    held[1].end(false);
    expect(await started()).toEqual([true, true, true, false]);
    held[0].end(true);
    expect(await started()).toEqual([true, true, true, true]);
    held[2].end(true);
    held[3].end(true);
    await expect(Promise.all(tries)).resolves.toEqual([true, false, true, true]);
  });

  it("counts the wait from the end of the check that began it", async () => {
    const t = new SignInThrottle(0);
    const slow = heldCheck();
    const attempt = t.attempt("ip", slow.check);
    await settle();
    clock += 20_000;
    slow.end(false);
    await expect(attempt).resolves.toBe(false);
    clock += 999;
    const next = heldCheck();
    await expect(t.attempt("ip", next.check)).rejects.toMatchObject({ retryAfterMs: 1 });
    expect(next.started()).toBe(false);
    clock += 1;
    next.end(true);
    await expect(t.attempt("ip", next.check)).resolves.toBe(true);
  });

  it("gives the turn on when a check throws, and doesn't count it", async () => {
    const t = new SignInThrottle(0);
    const broken = [heldCheck(), heldCheck(), heldCheck()];
    const tries = broken.map(({ check }) => t.attempt("ip", check));
    const after = heldCheck();
    const last = t.attempt("ip", after.check);
    for (const h of broken) h.fail(new Error("no database"));
    const ends = await Promise.allSettled(tries);
    expect(ends.map((end) => end.status)).toEqual(["rejected", "rejected", "rejected"]);
    after.end(true);
    await expect(last).resolves.toBe(true);
  });

  it("keeps nothing for an address once nobody tries there", async () => {
    const t = new SignInThrottle();
    const held = [heldCheck(), heldCheck()];
    const tries = held.map(({ check }) => t.attempt("ip", check));
    expect(t["lines"].size).toBe(1);
    held[0].end(true);
    await tries[0];
    expect(t["lines"].size).toBe(1);
    held[1].fail(new Error("no database"));
    await expect(tries[1]).rejects.toThrow("no database");
    expect(t["lines"].size).toBe(0);
  });
});
