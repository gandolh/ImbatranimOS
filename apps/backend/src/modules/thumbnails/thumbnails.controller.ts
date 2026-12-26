import { Controller, Get, NotFoundException, Query, Res } from "@nestjs/common";
import type { Response } from "express";

import { CallingApp } from "../app-identity/calling-app";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { RootPathQueryDto } from "../files/dto/files.dto";
import { ThumbnailsService } from "./thumbnails.service";

@Controller("thumbnails")
export class ThumbnailsController {
  constructor(private readonly thumbnails: ThumbnailsService) {}

  /**
   * GET /api/thumbnails?root&path → a WebP of at most 256 px, or 404 when none can be made, and then the asker shows
   * the file itself. The browser asks again each time, since the picture may have changed under its name.
   */
  @Get()
  async get(@CallingApp() who: AppIdentity | null, @Query() q: RootPathQueryDto, @Res() res: Response): Promise<void> {
    const bytes = await this.thumbnails.of(who, q.root, q.path);
    if (!bytes) throw new NotFoundException("No small picture can be made of this file");
    res.setHeader("Cache-Control", "private, no-cache");
    res.type("image/webp").send(bytes);
  }
}
