/** How many tries may wait for their turn at one address. One more is turned away. */
const MAX_WAITING = 5;

/** What a try that is turned away is told to wait. */
const TURNED_AWAY_MS = 1000;

/** A check takes scrypt's memory and a processor (`password.ts`), so the whole process runs this many at once. */
const MAX_CHECKS = 2;

/** This try wasn't checked: its address has to wait first. */
export class ThrottledError extends Error {
  override readonly name = "ThrottledError";
  constructor(readonly retryAfterMs: number) {
    super("Too many tries; wait before trying again");
  }
}

/** Lets a number of callers in at a time. The others wait outside, first come, first served. */
class Line {
  private inside = 0;
  private readonly outside: (() => void)[] = [];

  constructor(private readonly places: number) {}

  get waiting(): number {
    return this.outside.length;
  }

  get empty(): boolean {
    return this.inside === 0;
  }

  enter(): Promise<void> {
    if (this.inside >= this.places) return new Promise((resolve) => this.outside.push(resolve));
    this.inside++;
    return Promise.resolve();
  }

  /** The place goes straight to the next one, so nobody who comes in between can take it. */
  leave(): void {
    const next = this.outside.shift();
    if (next) next();
    else this.inside--;
  }
}

/**
 * Tries at the owner's password, per client address, with exponential backoff.
 *
 * Five free attempts, then each further failure doubles the wait from one
 * second up to fifteen minutes. A success clears the address. In memory on
 * purpose: a restart forgiving everyone is fine for a single-owner machine,
 * and it keeps an attacker from filling the database.
 *
 * Tries from one address are checked one after the other ({@link attempt}), so
 * each finds the count and the wait that the one before it left.
 */
export class SignInThrottle {
  private readonly failures = new Map<string, { count: number; until: number }>();
  /** Only the addresses with a try in progress. */
  private readonly lines = new Map<string, Line>();
  private readonly checks = new Line(MAX_CHECKS);

  constructor(
    private readonly free = 5,
    private readonly maxWaitMs = 15 * 60_000,
  ) {}

  /**
   * Runs one password check for this address and counts how it ended. Throws
   * {@link ThrottledError} instead when the address has to wait, or when enough
   * tries wait there already. A check that throws isn't counted.
   */
  async attempt(key: string, check: () => Promise<boolean>): Promise<boolean> {
    const line = this.lines.get(key) ?? new Line(1);
    if (line.waiting >= MAX_WAITING) throw new ThrottledError(TURNED_AWAY_MS);
    this.lines.set(key, line);
    await line.enter();
    try {
      const wait = this.waitFor(key);
      if (wait > 0) throw new ThrottledError(wait);
      const ok = await this.run(check);
      if (ok) this.succeed(key);
      else this.fail(key);
      return ok;
    } finally {
      line.leave();
      if (line.empty) this.lines.delete(key);
    }
  }

  private async run(check: () => Promise<boolean>): Promise<boolean> {
    await this.checks.enter();
    try {
      return await check();
    } finally {
      this.checks.leave();
    }
  }

  /** Milliseconds this address must still wait, or 0. */
  waitFor(key: string, now = Date.now()): number {
    const entry = this.failures.get(key);
    return entry ? Math.max(0, entry.until - now) : 0;
  }

  fail(key: string, now = Date.now()): void {
    const count = (this.failures.get(key)?.count ?? 0) + 1;
    const over = count - this.free;
    const wait = over > 0 ? Math.min(this.maxWaitMs, 1000 * 2 ** (over - 1)) : 0;
    this.failures.set(key, { count, until: now + wait });
    if (this.failures.size > 10_000) this.failures.clear();
  }

  succeed(key: string): void {
    this.failures.delete(key);
  }
}
