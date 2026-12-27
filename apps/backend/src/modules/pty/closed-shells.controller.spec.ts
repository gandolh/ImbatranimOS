process.env.DB_PATH = ":memory:";

import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { Server } from "http";
import request from "supertest";
import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { UpgradeRoutesModule } from "../../upgrade-routes";
import { AppTokens } from "../app-identity/app-tokens";
import { APP_TOKEN_HEADER } from "../app-identity/app-identity.types";
import { IdentityTestModule, TEST_COOKIE } from "../identity/testing";
import { PtyModule } from "./pty.module";

const SHELL = "/pty/shells/desktop-of-one-tab/token-for-window-1";

describe("/pty/shells", () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, UpgradeRoutesModule, PtyModule],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(() => app.close());

  const end = (path: string) => request(app.getHttpServer()).delete(path);

  it("answers the owner's own shell alone", async () => {
    await end(SHELL).expect(401);
    await end(SHELL).set("Cookie", TEST_COOKIE).expect(204);
    const token = "cd".repeat(32);
    app.get(AppTokens).register(token, "sid_test-session", {
      appId: "notes",
      instanceId: "window-2",
      windowId: "window-2",
      groups: ["notes"],
    });
    await end(SHELL).set("Cookie", TEST_COOKIE).set(APP_TOKEN_HEADER, token).expect(403);
  });

  it("refuses what can't be a desktop's id or a shell's token", async () => {
    await end("/pty/shells/short/token-for-window-1").set("Cookie", TEST_COOKIE).expect(400);
    await end("/pty/shells/desktop-of-one-tab/a%2Fb%2Fc%2Fd%2Fe").set("Cookie", TEST_COOKIE).expect(400);
  });
});
