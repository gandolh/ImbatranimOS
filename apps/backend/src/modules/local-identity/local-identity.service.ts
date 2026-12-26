import { Injectable, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes, timingSafeEqual } from "crypto";

import type { Env } from "../../config/env.schema";
import { DbService } from "../../db/db.service";
import { AuthenticationError, type Caller } from "../identity/identity.types";
import { connectionOf, KnownAddresses } from "./known-addresses";
import { hashPassword, verifyPassword } from "./password";
import { SignInThrottle } from "./throttle";

/** The session cookie. */
export const LOCAL_SESSION_COOKIE = "imb_session";

/** A local session lasts 30 days from sign-in; signing out or a restore ends it sooner. */
export const LOCAL_SESSION_TTL_MS = 30 * 24 * 60 * 60_000;

/** A password shorter than this is refused at setup and on change. */
export const MIN_PASSWORD_LENGTH = 10;

/** The subject every local session carries. There is one owner, so one subject. */
export const LOCAL_SUBJECT = "local-owner";

export class SetupRefusedError extends Error {
  override readonly name = "SetupRefusedError";
}

export interface LocalStatus {
  /** True once an owner has chosen a password. */
  setUp: boolean;
  /** True when the first-run claim also needs the operator's SETUP_TOKEN. */
  setupTokenRequired: boolean;
}

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

function readCookie(header: string | string[] | undefined, name: string): string | undefined {
  if (header === undefined) return undefined;
  const flat = Array.isArray(header) ? header.join("; ") : header;
  for (const pair of flat.split(";")) {
    const eq = pair.indexOf("=");
    if (eq === -1 || pair.slice(0, eq).trim() !== name) continue;
    const value = pair.slice(eq + 1).trim();
    return value.length > 0 ? value : undefined;
  }
  return undefined;
}

/**
 * The single-owner sign-in, the machine's only identity path
 * since the move off Ward (`decisions-estate-era.md`).
 *
 * `authenticate` turns a `Cookie` header into a {@link Caller} or throws
 * {@link AuthenticationError}. The global guard, `/api/me` and every
 * WebSocket upgrade call it, so there is no second code path.
 *
 * The session's `sid` is a prefix of its token hash, which is stable for the
 * session and reveals nothing usable.
 */
@Injectable()
export class LocalIdentityService implements OnModuleInit {
  private readonly throttle = new SignInThrottle();
  private readonly known = new KnownAddresses();
  private readonly signInsEnded: (() => void)[] = [];
  private setupToken: string | undefined;
  private trustProxy = false;

  constructor(
    private readonly dbs: DbService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** The operator's out-of-band first-run token and the proxy's setting, from the environment. */
  onModuleInit(): void {
    this.setupToken = this.config.get("SETUP_TOKEN", { infer: true });
    this.trustProxy = this.config.get("TRUST_PROXY", { infer: true });
  }

  private owner(): { username: string; password_hash: string } | undefined {
    return this.dbs.db.prepare("SELECT username, password_hash FROM local_owner WHERE id = 1").get() as
      { username: string; password_hash: string } | undefined;
  }

  status(): LocalStatus {
    const setUp = this.owner() !== undefined;
    return { setUp, setupTokenRequired: !setUp && !!this.setupToken };
  }

  /**
   * Claim the machine: the first owner's name and password. Refused once an
   * owner exists, and refused without the right `SETUP_TOKEN` when one is set.
   */
  async setUp(input: { username: string; password: string; setupToken?: string }): Promise<void> {
    if (this.owner()) throw new SetupRefusedError("This machine already has an owner");
    if (this.setupToken) {
      const given = Buffer.from(input.setupToken ?? "");
      const want = Buffer.from(this.setupToken);
      if (given.length !== want.length || !timingSafeEqual(given, want)) {
        throw new SetupRefusedError("The setup token is not right");
      }
    }
    this.checkPassword(input.password);
    const username = input.username.trim();
    if (!username) throw new SetupRefusedError("Choose a name");
    const now = Date.now();
    const passwordHash = await hashPassword(input.password);
    try {
      this.dbs.db
        .prepare("INSERT INTO local_owner (id, username, password_hash, created_at, updated_at) VALUES (1, ?, ?, ?, ?)")
        .run(username, passwordHash, now, now);
    } catch {
      throw new SetupRefusedError("This machine already has an owner");
    }
  }

  /**
   * One counted try at the owner's password. It may wait for its turn, so the
   * stored hash is read when the check starts. A right password gives back the
   * hash it was checked against.
   *
   * With TRUST_PROXY the address is the visitor's own, and only a known one has
   * a count for itself. Without it each address has one, and behind a proxy
   * that is one for everybody.
   */
  private async tryPassword(password: string, address: string): Promise<string | undefined> {
    const count = this.trustProxy ? this.known.countFor(address) : connectionOf(address);
    let checked: string | undefined;
    const ok = await this.throttle.attempt(count, async () => {
      checked = this.owner()?.password_hash;
      return checked !== undefined && (await verifyPassword(password, checked));
    });
    return ok ? checked : undefined;
  }

  /**
   * Check the password and open a session. Returns the raw cookie value.
   *
   * One statement asks for the checked hash and opens the session, so a
   * session belongs to the password that is stored when it opens.
   */
  async signIn(password: string, address: string): Promise<{ token: string; expiresAt: number }> {
    const checked = await this.tryPassword(password, address);
    if (checked === undefined) throw new AuthenticationError("Wrong password");
    const now = Date.now();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = now + LOCAL_SESSION_TTL_MS;
    const { changes } = this.dbs.db
      .prepare(
        `INSERT INTO local_session (token_hash, created_at, last_seen, expires_at)
         SELECT ?, ?, ?, ? FROM local_owner WHERE id = 1 AND password_hash = ?`,
      )
      .run(hash(token), now, now, expiresAt, checked);
    if (changes === 0) throw new AuthenticationError("Wrong password");
    this.known.add(address);
    return { token, expiresAt };
  }

  /** Cookie → live session, or `AuthenticationError`. */
  authenticate(cookieHeader: string | string[] | undefined, now = Date.now()): Promise<Caller> {
    try {
      return Promise.resolve(this.resolve(cookieHeader, now));
    } catch (err) {
      return Promise.reject(err as Error);
    }
  }

  private resolve(cookieHeader: string | string[] | undefined, now: number): Caller {
    const token = readCookie(cookieHeader, LOCAL_SESSION_COOKIE);
    if (!token) throw new AuthenticationError("No session");
    const tokenHash = hash(token);
    const row = this.dbs.db
      .prepare("SELECT expires_at, last_seen FROM local_session WHERE token_hash = ?")
      .get(tokenHash) as { expires_at: number; last_seen: number } | undefined;
    const owner = this.owner();
    if (!row || row.expires_at <= now || !owner) {
      throw new AuthenticationError("Session is not active");
    }
    if (now - row.last_seen > 60_000) {
      this.dbs.db.prepare("UPDATE local_session SET last_seen = ? WHERE token_hash = ?").run(now, tokenHash);
    }
    return {
      subject: LOCAL_SUBJECT,
      username: owner.username,
      sid: `local-${tokenHash.slice(0, 16)}`,
    };
  }

  /** End the session this cookie names. Silent when there is none. */
  signOut(cookieHeader: string | string[] | undefined): void {
    const token = readCookie(cookieHeader, LOCAL_SESSION_COOKIE);
    if (!token) return;
    this.dbs.db.prepare("DELETE FROM local_session WHERE token_hash = ?").run(hash(token));
  }

  /** After a restore: end every local session, and know no address any more. */
  revokeAll(): void {
    this.dbs.db.prepare("DELETE FROM local_session").run();
    this.known.forgetAll();
    for (const listener of this.signInsEnded) listener();
  }

  /** Called once a password change or a restore has ended sign-ins. Signing out and an expiry don't call it. */
  onSignInsEnded(listener: () => void): void {
    this.signInsEnded.push(listener);
  }

  /**
   * Change the owner's password. Every other session ends; the one that asked
   * keeps going, so changing a password does not throw you out. A wrong current
   * password counts as a wrong sign-in from that address does.
   *
   * The statement asks for the checked hash, so a change belongs to the password
   * that is stored when it is made. After it, only this address is known.
   */
  async changePassword(
    current: string,
    next: string,
    cookieHeader: string | string[] | undefined,
    address: string,
  ): Promise<void> {
    const checked = await this.tryPassword(current, address);
    if (checked === undefined) throw new AuthenticationError("The current password is not right");
    this.checkPassword(next);
    const nextHash = await hashPassword(next);
    const keep = readCookie(cookieHeader, LOCAL_SESSION_COOKIE);
    const { db } = this.dbs;
    db.transaction(() => {
      const { changes } = db
        .prepare("UPDATE local_owner SET password_hash = ?, updated_at = ? WHERE id = 1 AND password_hash = ?")
        .run(nextHash, Date.now(), checked);
      if (changes === 0) throw new AuthenticationError("The current password is not right");
      db.prepare("DELETE FROM local_session WHERE token_hash <> ?").run(keep ? hash(keep) : "");
    })();
    this.known.forgetAll();
    this.known.add(address);
    for (const listener of this.signInsEnded) listener();
  }

  private checkPassword(password: string): void {
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new SetupRefusedError(`Use at least ${MIN_PASSWORD_LENGTH} characters`);
    }
  }
}
