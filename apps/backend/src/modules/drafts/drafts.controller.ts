import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";

import type { AppIdentity } from "../app-identity/app-identity.types";
import { MAX_APP_TOKENS } from "../app-identity/app-tokens";
import { INSTANCE_ID } from "../app-identity/app-tokens.controller";
import { CallingApp } from "../app-identity/calling-app";
import { DraftsService, type Draft, type DraftOf } from "./drafts.service";

/** The `code` in a 403's body when a call for a draft carries no app. */
export const DRAFTS_NEED_APP = "DRAFTS_NEED_APP";

const ROOTS = ["home", "notes"] as const;
const DRAFT_ID = /^[A-Za-z0-9-]{16,64}$/;

/** Either a file's root and path, or the id of a text that has no file yet. */
export class DraftOfDto {
  @IsOptional()
  @IsIn(ROOTS)
  root?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  path?: string;

  @IsOptional()
  @IsString()
  @Matches(DRAFT_ID)
  id?: string;
}

export class SaveDraftDto extends DraftOfDto {
  /** Checked in bytes by the service; the JSON body limit bounds it first. */
  @IsString()
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  version?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string | null;
}

export class LoadDraftDto extends DraftOfDto {
  /** The running copies that are still there: what a copy outside this list left may be taken over. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_APP_TOKENS)
  @IsString({ each: true })
  @Matches(INSTANCE_ID, { each: true })
  open?: string[];
}

/**
 * `/api/system/drafts`: `system.drafts`, an app's unsaved text. The drafts are the calling app's, named from its
 * token; a call with no app token has none and is refused.
 *
 * - `PUT` `{ root, path }` or `{ id }`, with `{ text, version?, name? }` → 204, 413 over 1 MiB;
 * - `POST load` the same, with `{ open? }` → `{ draft }`, null when there is none;
 * - `DELETE ?root=&path=` or `?id=` → 204, whether or not there was one.
 */
@Controller("system/drafts")
export class DraftsController {
  constructor(private readonly drafts: DraftsService) {}

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  save(@CallingApp() app: AppIdentity | null, @Body() dto: SaveDraftDto): Promise<void> {
    const { text, version = null, name = null } = dto;
    return this.drafts.save(needsApp(app), draftOf(dto), { text, version, name });
  }

  @Post("load")
  @HttpCode(HttpStatus.OK)
  async load(@CallingApp() app: AppIdentity | null, @Body() dto: LoadDraftDto): Promise<{ draft: Draft | null }> {
    return { draft: await this.drafts.load(needsApp(app), draftOf(dto), dto.open) };
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  drop(@CallingApp() app: AppIdentity | null, @Query() dto: DraftOfDto): Promise<void> {
    return this.drafts.drop(needsApp(app), draftOf(dto));
  }
}

function draftOf({ root, path, id }: DraftOfDto): DraftOf {
  if (id !== undefined && root === undefined && path === undefined) return { id };
  if (id !== undefined || root === undefined || path === undefined) {
    throw new BadRequestException("A draft is of a file, by its root and path, or of a new text, by its id");
  }
  const segments = path.split("/").filter((s) => s !== "" && s !== ".");
  if (segments.length === 0 || segments.includes("..") || path.includes("\0")) {
    throw new BadRequestException("That path names no file inside the root");
  }
  return { root, path: segments.join("/") };
}

function needsApp(app: AppIdentity | null): AppIdentity {
  if (app) return app;
  throw new ForbiddenException({
    statusCode: 403,
    error: "Forbidden",
    code: DRAFTS_NEED_APP,
    message: "Only an app has drafts, and this call carries no app token",
  });
}
