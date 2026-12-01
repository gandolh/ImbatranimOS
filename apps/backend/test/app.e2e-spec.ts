process.env.DB_PATH = ":memory:";

import { Test, type TestingModule } from "@nestjs/testing";
import { type INestApplication, ValidationPipe } from "@nestjs/common";
import type { Server } from "http";
import request from "supertest";
import { AppModule } from "./../src/app.module";

describe("AppModule (e2e)", () => {
  let app: INestApplication<Server>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it("rejects an unauthenticated API request (401)", () => {
    return request(app.getHttpServer()).get("/api/sticky-notes").expect(401);
  });
});
