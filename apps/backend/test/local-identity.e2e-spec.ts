import { Global, Module, ValidationPipe, type INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import type { Server } from "http";
import request from "supertest";

import { DbModule } from "../src/db/db.module";
import { IdentityModule } from "../src/modules/identity/identity.module";

async function boot(env: Record<string, string>): Promise<INestApplication<Server>> {
  const values: Record<string, string> = { DB_PATH: ":memory:", ...env };

  @Global()
  @Module({
    providers: [
      {
        provide: ConfigService,
        useValue: { get: (key: string) => values[key] },
      },
    ],
    exports: [ConfigService],
  })
  class TestConfig {}

  const moduleRef = await Test.createTestingModule({
    imports: [TestConfig, DbModule, IdentityModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication & INestApplication<Server>>();
  // As main.ts does.
  if (values.TRUST_PROXY) app.set("trust proxy", 1);
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}

const PASSWORD = "correct horse battery";
const WITH_REAL_HASHING_MS = 20_000;

interface IdentityBody {
  setUp: boolean;
  setupTokenRequired: boolean;
}
const identity = async (http: ReturnType<typeof request>) => (await http.get("/api/identity")).body as IdentityBody;
const sessionCookie = (res: request.Response) =>
  [res.headers["set-cookie"]].flat().find((c) => c?.startsWith("imb_session="));

describe("the local sign-in (e2e)", () => {
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;

  beforeEach(async () => {
    app = await boot({});
    http = request(app.getHttpServer());
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it("says it is unclaimed, and nobody is signed in", async () => {
    const res = await http.get("/api/identity").expect(200);
    expect(res.body).toEqual({ setUp: false, setupTokenRequired: false });
    await http.get("/api/me").expect(401);
  });

  it("is claimed once, then signs the owner in with an httpOnly cookie the guard accepts", async () => {
    await http.post("/api/identity/local/setup").send({ username: "Ana", password: "short" }).expect(400);
    await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
    await http
      .post("/api/identity/local/setup")
      .send({ username: "Mallory", password: "another long one" })
      .expect(409);
    expect((await identity(http)).setUp).toBe(true);

    await http.post("/api/identity/local/sign-in").send({ password: "not the password" }).expect(401);
    const signedIn = await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(204);
    const cookie = sessionCookie(signedIn);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const me = await http.get("/api/me").set("Cookie", cookie!.split(";")[0]).expect(200);
    expect(me.body).toEqual({
      user: { subject: "local-owner", username: "Ana" },
    });
  });

  it("marks the cookie Secure when a TLS proxy says the browser used HTTPS", async () => {
    await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
    const plain = await http.post("/api/identity/local/sign-in").send({ password: PASSWORD });
    expect(sessionCookie(plain)).not.toMatch(/Secure/i);
    const proxied = await http
      .post("/api/identity/local/sign-in")
      .set("X-Forwarded-Proto", "https")
      .send({ password: PASSWORD });
    expect(sessionCookie(proxied)).toMatch(/Secure/i);
  });

  it("signing out ends the session", async () => {
    await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
    const cookie = sessionCookie(await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }))!.split(
      ";",
    )[0];
    await http.post("/api/identity/local/sign-out").set("Cookie", cookie).expect(204);
    await http.get("/api/me").set("Cookie", cookie).expect(401);
  });

  it(
    "slows down a guesser: after five misses the next is 429 with Retry-After",
    async () => {
      await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
      jest.spyOn(Date, "now").mockReturnValue(Date.now());
      for (let i = 0; i < 5; i++) {
        await http
          .post("/api/identity/local/sign-in")
          .send({ password: `guess ${i}` })
          .expect(401);
      }
      await http.post("/api/identity/local/sign-in").send({ password: "guess 5" }).expect(401);
      const blocked = await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(429);
      expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    },
    WITH_REAL_HASHING_MS,
  );

  it(
    "checks six of 60 guesses sent together, answers the rest 429, and takes the password after the wait",
    async () => {
      await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
      let clock = Date.now();
      jest.spyOn(Date, "now").mockImplementation(() => clock);
      // One server for all of them: supertest opens and closes one of its own for each request otherwise.
      await app.listen(0, "127.0.0.1");
      const guesses = await Promise.all(
        Array.from({ length: 60 }, (_, i) => http.post("/api/identity/local/sign-in").send({ password: `guess ${i}` })),
      );
      expect(guesses.filter((res) => res.status === 401)).toHaveLength(6);
      const turnedAway = guesses.filter((res) => res.status === 429);
      expect(turnedAway).toHaveLength(54);
      expect(new Set(turnedAway.map((res) => res.headers["retry-after"]))).toEqual(new Set(["1"]));

      await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(429);
      clock += 1000;
      await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(204);
    },
    WITH_REAL_HASHING_MS,
  );

  it(
    "slows down guesses at the current password too, with Retry-After",
    async () => {
      await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
      jest.spyOn(Date, "now").mockReturnValue(Date.now());
      const signedIn = await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(204);
      const cookie = sessionCookie(signedIn)?.split(";")[0] ?? "";
      const change = (current: string) =>
        http
          .post("/api/identity/local/password")
          .set("Cookie", cookie)
          .send({ current, next: "a brand new passphrase" });
      for (let i = 0; i < 6; i++) await change(`guess ${i}`).expect(401);
      const blocked = await change(PASSWORD).expect(429);
      expect(blocked.headers["retry-after"]).toBe("1");
      await http.get("/api/me").set("Cookie", cookie).expect(200);
    },
    WITH_REAL_HASHING_MS,
  );

  it(
    "changing the password keeps this session and ends the others",
    async () => {
      await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
      const signIn = async () =>
        sessionCookie(await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }))!.split(";")[0];
      const laptop = await signIn();
      const phone = await signIn();
      await http
        .post("/api/identity/local/password")
        .set("Cookie", laptop)
        .send({ current: PASSWORD, next: "a brand new passphrase" })
        .expect(204);
      await http.get("/api/me").set("Cookie", laptop).expect(200);
      await http.get("/api/me").set("Cookie", phone).expect(401);
      await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(401);
    },
    WITH_REAL_HASHING_MS,
  );
});

describe("the local sign-in behind a proxy (e2e)", () => {
  /** Made-up addresses, as the proxy writes them into the header. */
  const HOME = "192.0.2.1";
  const elsewhere = (n: number) => `198.51.100.${n}`;
  let app: INestApplication<Server>;
  let http: ReturnType<typeof request>;
  let clock: number;

  const signIn = (password: string, forwardedFor: string) =>
    http.post("/api/identity/local/sign-in").set("X-Forwarded-For", forwardedFor).send({ password });

  beforeEach(async () => {
    app = await boot({ TRUST_PROXY: "true" });
    http = request(app.getHttpServer());
    await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
    clock = Date.now();
    jest.spyOn(Date, "now").mockImplementation(() => clock);
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it(
    "counts an address that had the right password apart from all others",
    async () => {
      await signIn(PASSWORD, HOME).expect(204);
      const ends: number[] = [];
      for (let i = 0; i < 20; i++) ends.push((await signIn(`guess ${i}`, elsewhere(1))).status);
      expect(ends).toEqual([...Array<number>(6).fill(401), ...Array<number>(14).fill(429)]);
      await signIn(PASSWORD, HOME).expect(204);
      await signIn(PASSWORD, elsewhere(1)).expect(429);
    },
    WITH_REAL_HASHING_MS,
  );

  it(
    "counts wrong passwords from ten addresses like ten from one",
    async () => {
      const ends: number[] = [];
      for (let i = 0; i < 10; i++) ends.push((await signIn(`guess ${i}`, elsewhere(i))).status);
      expect(ends).toEqual([...Array<number>(6).fill(401), ...Array<number>(4).fill(429)]);
      // A new place waits with them until its first right password, and has a count of its own from then on.
      expect((await signIn(PASSWORD, elsewhere(10)).expect(429)).headers["retry-after"]).toBe("1");
      clock += 1000;
      await signIn(PASSWORD, elsewhere(10)).expect(204);
    },
    WITH_REAL_HASHING_MS,
  );

  it(
    "takes the last address of the header, which the proxy wrote",
    async () => {
      await signIn(PASSWORD, HOME).expect(204);
      for (let i = 0; i < 6; i++) await signIn(`guess ${i}`, `${HOME}, ${elsewhere(i)}`).expect(401);
      await signIn("guess 6", `${HOME}, ${elsewhere(6)}`).expect(429);
      await signIn(PASSWORD, HOME).expect(204);
    },
    WITH_REAL_HASHING_MS,
  );
});

describe("the local sign-in with a SETUP_TOKEN (e2e)", () => {
  it("needs the operator token to claim the machine", async () => {
    const app = await boot({ SETUP_TOKEN: "printed-on-the-console" });
    const http = request(app.getHttpServer());
    try {
      expect((await identity(http)).setupTokenRequired).toBe(true);
      await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(400);
      await http
        .post("/api/identity/local/setup")
        .send({ username: "Ana", password: PASSWORD, setupToken: "a guess" })
        .expect(400);
      await http
        .post("/api/identity/local/setup")
        .send({
          username: "Ana",
          password: PASSWORD,
          setupToken: "printed-on-the-console",
        })
        .expect(204);
      expect(await identity(http)).toEqual({
        setUp: true,
        setupTokenRequired: false,
      });
    } finally {
      await app.close();
    }
  });
});

describe("an old environment that still sets WARD_* (e2e)", () => {
  it("changes nothing: the machine still asks to be claimed and signs in itself", async () => {
    const app = await boot({
      WARD_PUBLIC_ORIGIN: "https://estate.test",
      WARD_API_BASE_PATH: "/old-api",
      WARD_APP_KEY: "not-a-real-key",
    });
    const http = request(app.getHttpServer());
    try {
      expect(await identity(http)).toEqual({
        setUp: false,
        setupTokenRequired: false,
      });
      await http.post("/api/identity/local/setup").send({ username: "Ana", password: PASSWORD }).expect(204);
      await http.post("/api/identity/local/sign-in").send({ password: PASSWORD }).expect(204);
    } finally {
      await app.close();
    }
  });
});
