import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import * as fs from "fs/promises";
import { dirname, join } from "path";

import { SYSTEM_GROUP, type AppIdentity } from "../app-identity/app-identity.types";
import { APP_ID, INSTANCE_ID } from "../app-identity/app-tokens.controller";
import { CallingApp, requireUser } from "../app-identity/calling-app";
import { FileGrants, type GrantKind } from "../app-identity/file-grants.service";
import type { ModeOp } from "../app-identity/mode-store.service";
import { FilesService } from "./files.service";
import { RecentService } from "./recent.service";

const ROOTS = ["home", "notes"] as const;

export class GrantFileDto {
  @IsString()
  @Matches(INSTANCE_ID)
  instanceId!: string;

  @IsString()
  @Matches(APP_ID)
  appId!: string;

  @IsIn(ROOTS)
  root!: string;

  @IsString()
  @MaxLength(1024)
  path!: string;

  @IsOptional()
  @IsIn(["file", "folder"])
  expect?: "file" | "folder";

  @IsOptional()
  @IsBoolean()
  withFolder?: boolean;

  @IsOptional()
  @IsBoolean()
  withAssets?: boolean;
}

@Controller("files/grants")
export class GrantsController {
  constructor(
    private readonly files: FilesService,
    private readonly grants: FileGrants,
    private readonly recent: RecentService,
  ) {}

  @Post()
  @HttpCode(204)
  async grant(@CallingApp() who: AppIdentity | null, @Body() dto: GrantFileDto): Promise<void> {
    if (dto.appId === SYSTEM_GROUP) {
      throw new BadRequestException(`${SYSTEM_GROUP} is a group, not an app`);
    }
    const { abs, key } = await this.files.resolveSafe(dto.root, dto.path);
    const stat = await fs.stat(abs).catch(() => null);
    if (stat && !stat.isFile() && !stat.isDirectory()) {
      throw new BadRequestException("Only a file or a folder can be given");
    }
    const kind: GrantKind = stat?.isDirectory() ? "folder" : "file";
    if (!stat && dto.expect === "folder") {
      throw new NotFoundException("There is no folder there");
    }
    if (dto.withFolder && who !== null) {
      throw new ForbiddenException(`${who.appId} may not give a file's folder: only the OS does`);
    }
    if (dto.withAssets && who !== null) {
      throw new ForbiddenException(`${who.appId} may not give the assets folder beside a file: only the OS does`);
    }
    if ((dto.withFolder || dto.withAssets) && kind !== "file") {
      throw new BadRequestException("Only a file comes with its folder");
    }
    if (dto.expect !== undefined && dto.expect !== kind) {
      throw new BadRequestException(kind === "folder" ? "That is a folder" : "That is not a folder");
    }
    let given: GrantKind = kind;
    if (who !== null) given = this.handOn(who, dto, key, kind, stat !== null);
    const target = { instanceId: dto.instanceId, appId: dto.appId };
    this.grants.grant(target, key, given);
    if (!dto.withFolder && !dto.withAssets) return;
    const there = await fs.stat(dirname(abs)).catch(() => null);
    if (dirname(key) === key || !there?.isDirectory()) return;
    if (dto.withFolder) this.grants.grant(target, dirname(key), "listing");
    if (dto.withAssets) {
      const assets = await fs.lstat(join(dirname(abs), "assets")).catch(() => null);
      const assetsKey = join(dirname(key), "assets");
      if (
        (assets === null || assets.isDirectory()) &&
        !this.grants.ownedByAnother(dto.appId, [dirname(key), assetsKey])
      ) {
        this.grants.grant(target, assetsKey, "assets");
      }
    }
  }

  private handOn(who: AppIdentity, dto: GrantFileDto, key: string, kind: GrantKind, exists: boolean): GrantKind {
    const mine = who.appId === dto.appId;
    if (kind === "file" && exists) {
      const canRead = this.files.can(who, "read", key) !== null;
      const canWrite = this.files.can(who, "write", key) !== null;
      if (canRead && canWrite) return "file";
      const recent = mine ? this.recent.ownRecent(dto.root, dto.path, who.appId) : null;
      if (recent?.kind === "file") return recent.writable ? "file" : "read";
      this.files.assertCan(who, "read", key, dto.root, dto.path);
      return "read";
    }
    if (kind === "folder" && mine && this.recent.ownRecent(dto.root, dto.path, who.appId)?.kind === "folder") {
      return "folder";
    }
    const ops: ModeOp[] = kind === "folder" ? ["list", "write"] : ["create"];
    for (const op of ops) {
      this.files.assertCan(who, op, key, dto.root, dto.path);
    }
    return kind;
  }

  @Delete(":instanceId")
  @HttpCode(204)
  revoke(@CallingApp() who: AppIdentity | null, @Param("instanceId") instanceId: string): void {
    requireUser(who, "end what a window was given");
    if (!INSTANCE_ID.test(instanceId)) {
      throw new BadRequestException("Not an instance id");
    }
    this.grants.revokeInstance(instanceId);
  }
}
