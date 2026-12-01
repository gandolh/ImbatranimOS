import {
  Body,
  Controller,
  Delete,
  Get,
  Head,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { createReadStream } from "fs";
import { request, type IncomingHttpHeaders } from "http";
import { extname } from "path";
import { pipeline } from "stream";

import { LeaseDto } from "./dto/lease.dto";
import { InspectUrlDto, InstallUrlDto } from "./dto/url.dto";
import { LEASE_MS, MarketplaceServers } from "./marketplace-servers.service";
import { MarketplaceUrlApps } from "./marketplace-url.service";
import { MarketplaceService } from "./marketplace.service";

const CONTENT_TYPES: Record<string, string> = {
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".html": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
};

const DROPPED_REQUEST_HEADERS = new Set([
  "cookie",
  "authorization",
  "host",
  "connection",
  "keep-alive",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const DROPPED_RESPONSE_HEADERS = new Set([
  "set-cookie",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "content-security-policy",
  "access-control-allow-origin",
  "access-control-allow-credentials",
  "cross-origin-opener-policy",
  "cross-origin-embedder-policy",
  "cross-origin-resource-policy",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
  "clear-site-data",
  "service-worker-allowed",
  "strict-transport-security",
]);

@Controller("marketplace")
export class MarketplaceController {
  constructor(
    private readonly marketplace: MarketplaceService,
    private readonly servers: MarketplaceServers,
    private readonly urlApps: MarketplaceUrlApps,
  ) {}

  @Get()
  list() {
    return this.marketplace.list();
  }

  @Post("apps/:id/install")
  @HttpCode(HttpStatus.ACCEPTED)
  install(@Param("id") id: string) {
    return this.marketplace.install(id);
  }

  @Delete("apps/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async uninstall(@Param("id") id: string, @Query("removeData") removeData?: string): Promise<void> {
    await this.marketplace.uninstall(id, { removeData: removeData === "1" });
  }

  @Get("apps/:id/log")
  async log(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const text = await this.marketplace.log(id);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(text);
  }

  @Post("url/inspect")
  @HttpCode(HttpStatus.OK)
  inspect(@Body() dto: InspectUrlDto) {
    return this.urlApps.inspect(dto.url);
  }

  @Post("url/install")
  @HttpCode(HttpStatus.OK)
  installFromUrl(@Body() dto: InstallUrlDto) {
    return this.urlApps.install(dto.pending, dto.trust === true);
  }

  @Delete("url/pending/:pending")
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelPending(@Param("pending") pending: string): Promise<void> {
    await this.urlApps.cancel(pending);
  }

  @Get("apps/:id/b/:buildId/*path")
  async file(
    @Param("id") id: string,
    @Param("buildId") buildId: string,
    @Param("path") path: string[] | string,
    @Res() res: Response,
  ): Promise<void> {
    const segments = Array.isArray(path) ? path : path.split("/");
    const abs = await this.marketplace.servedFile(id, buildId, segments);
    res.setHeader("Content-Type", CONTENT_TYPES[extname(abs).toLowerCase()] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    pipeline(createReadStream(abs), res, () => undefined);
  }

  @Post("apps/:id/lease")
  async lease(@Param("id") id: string, @Body() dto: LeaseDto) {
    this.marketplace.refuseUnlessNative(id);
    const { lease } = await this.servers.acquire(id, () => this.marketplace.serverSpec(id), dto.lease);
    return { lease, renewMs: Math.floor(LEASE_MS / 2) };
  }

  @Delete("apps/:id/lease/:lease")
  @HttpCode(HttpStatus.NO_CONTENT)
  release(@Param("id") id: string, @Param("lease") lease: string): void {
    this.marketplace.refuseUnlessNative(id);
    this.servers.release(id, lease);
  }

  @Get("apps/:id/server/*path")
  @Head("apps/:id/server/*path")
  proxy(@Param("id") id: string, @Req() req: Request, @Res() res: Response): void {
    this.marketplace.refuseUnlessNative(id);
    const port = this.servers.portFor(id);
    if (port === null) {
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: 503,
        message: "The app server is not running",
      });
      return;
    }
    const prefix = `/api/marketplace/apps/${id}/server`;
    const url = req.originalUrl;
    const path = url.startsWith(prefix) ? url.slice(prefix.length) || "/" : "/";
    const headers: IncomingHttpHeaders = {};
    for (const [name, value] of Object.entries(req.headers)) {
      if (!DROPPED_REQUEST_HEADERS.has(name)) headers[name] = value;
    }
    const upstream = request(
      {
        host: "127.0.0.1",
        port,
        path,
        method: req.method,
        headers,
        timeout: 30_000,
      },
      (answer) => {
        res.status(answer.statusCode ?? 502);
        for (const [name, value] of Object.entries(answer.headers)) {
          if (value !== undefined && !DROPPED_RESPONSE_HEADERS.has(name)) {
            res.setHeader(name, value);
          }
        }
        pipeline(answer, res, () => undefined);
      },
    );
    upstream.on("timeout", () => upstream.destroy(new Error("timeout")));
    upstream.on("error", () => {
      if (!res.headersSent) {
        res.status(HttpStatus.BAD_GATEWAY).json({
          statusCode: 502,
          message: "The app server did not answer",
        });
      } else {
        res.destroy();
      }
    });
    upstream.end();
  }
}
