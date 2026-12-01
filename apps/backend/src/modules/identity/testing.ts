import { Global, Injectable, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import type { ConfigService } from "@nestjs/config";

import { DbService } from "../../db/db.service";
import type { Env } from "../../config/env.schema";
import { LOCAL_SESSION_COOKIE, LocalIdentityService } from "../local-identity/local-identity.service";
import { AppIdentityGuard } from "../app-identity/app-identity.guard";
import { AppTokens } from "../app-identity/app-tokens";
import { SessionGuard } from "./identity.guard";
import { AuthenticationError, type Caller } from "./identity.types";

const TEST_TOKEN = "test-session";

export const TEST_COOKIE = `${LOCAL_SESSION_COOKIE}=${TEST_TOKEN}`;

@Injectable()
export class FakeIdentityService extends LocalIdentityService {
  private readonly sessions = new Map<string, Caller>();

  constructor() {
    super(undefined as unknown as DbService, undefined as unknown as ConfigService<Env, true>);
    this.signInAs(TEST_TOKEN, "subject_test");
  }

  override onModuleInit(): void {}

  signInAs(token: string, subject: string): void {
    this.sessions.set(token, {
      subject,
      username: subject,
      sid: `sid_${token}`,
    });
  }

  forget(token: string = TEST_TOKEN): void {
    this.sessions.delete(token);
  }

  override authenticate(cookieHeader: string | string[] | undefined): Promise<Caller> {
    const flat = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : (cookieHeader ?? "");
    let token: string | undefined;
    for (const pair of flat.split(";")) {
      const eq = pair.indexOf("=");
      if (eq === -1) continue;
      if (pair.slice(0, eq).trim() !== LOCAL_SESSION_COOKIE) continue;
      const value = pair.slice(eq + 1).trim();
      if (value) token = value;
    }

    const session = token === undefined ? undefined : this.sessions.get(token);
    return session ? Promise.resolve(session) : Promise.reject(new AuthenticationError("Session is not active"));
  }
}

@Global()
@Module({
  providers: [
    { provide: LocalIdentityService, useClass: FakeIdentityService },
    AppTokens,
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: AppIdentityGuard },
  ],
  exports: [LocalIdentityService, AppTokens],
})
export class IdentityTestModule {}

export function makeTestDb(): DbService {
  const config = {
    get: (key: string) => (key === "DB_PATH" ? ":memory:" : undefined),
  } as unknown as ConfigService<Env, true>;
  const db = new DbService(config);
  db.onModuleInit();
  return db;
}

export function makeLocalIdentity(db: DbService): LocalIdentityService {
  const config = {
    get: () => undefined,
  } as unknown as ConfigService<Env, true>;
  const identity = new LocalIdentityService(db, config);
  identity.onModuleInit();
  return identity;
}
