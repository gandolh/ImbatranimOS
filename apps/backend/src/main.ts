import { NestFactory } from "@nestjs/core";
import { Logger, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { json } from "express";
import { AppModule } from "./app.module";
import { securityHeadersFor } from "./security-headers";
import { precompressedAssets } from "./static-assets";
import { browserProxyOriginOf, ignoredEnvNotice, listenHostOf, type Env } from "./config/env.schema";
import { serverOptions } from "./server-options";
import { DbService } from "./db/db.service";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, serverOptions);
  const config = app.get(ConfigService<Env, true>);
  const notice = ignoredEnvNotice(process.env);
  if (notice) new Logger("Config").warn(notice);

  if (config.get("TRUST_PROXY")) {
    app.getHttpAdapter().getInstance().set("trust proxy", 1);
  }

  app.use(
    securityHeadersFor(
      browserProxyOriginOf({
        FRONTEND_URL: config.get("FRONTEND_URL"),
        BROWSER_PROXY_PORT: config.get("BROWSER_PROXY_PORT"),
        BROWSER_PROXY_ORIGIN: config.get("BROWSER_PROXY_ORIGIN"),
      }),
      config.get("EXTRA_ADDRESSES"),
    ),
  );
  const staticRoot = config.get("STATIC_ROOT", { infer: true });
  if (staticRoot) app.use(precompressedAssets(staticRoot));
  app.use(json({ limit: "16mb" }));
  app.setGlobalPrefix("api");
  app.enableCors({ origin: config.get("FRONTEND_URL"), credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  app.enableShutdownHooks();

  const httpAdapter = app.getHttpAdapter();
  const db = app.get(DbService);
  httpAdapter.get("/health", (_req: unknown, res: { json: (data: unknown) => void }) => {
    res.json(db.migrationFailure ? { status: "degraded", reason: db.migrationFailure } : { status: "ok" });
  });

  const port = config.get("PORT", { infer: true });
  const host = listenHostOf(config.get("LISTEN_ADDRESS", { infer: true }));
  await (host === undefined ? app.listen(port) : app.listen(port, host));
}
void bootstrap();
