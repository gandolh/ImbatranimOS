import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
} from "@nestjs/common";
import { IsOptional, IsString, Matches } from "class-validator";

import { DbService } from "../../db/db.service";
import type { Caller } from "../identity/identity.types";
import { APP_TOKEN_HEADER, SYSTEM_GROUP, type AppIdentity } from "./app-identity.types";
import { APP_TOKEN_SHAPE, AppTokens } from "./app-tokens";
import { callingApp, type IdentifiedRequest } from "./calling-app";
import { FileGrants } from "./file-grants.service";
import { groupsOf } from "./install-group";
import { InstalledApps } from "./installed-apps";

export const APP_ID = /^[a-z][a-z0-9-]{1,39}$/;
export const INSTANCE_ID = /^[A-Za-z0-9-]{1,64}$/;

export class RegisterAppTokenDto {
  @IsString()
  @Matches(APP_TOKEN_SHAPE)
  token!: string;

  @IsString()
  @Matches(APP_ID)
  appId!: string;

  @IsString()
  @Matches(INSTANCE_ID)
  instanceId!: string;

  @IsOptional()
  @IsString()
  @Matches(INSTANCE_ID)
  windowId?: string | null;
}

export interface AppIdentityResponse {
  app: AppIdentity | null;
}

type Req = IdentifiedRequest & { caller?: Caller };

@Controller("system/app-tokens")
export class AppTokensController {
  constructor(
    private readonly tokens: AppTokens,
    private readonly dbs: DbService,
    private readonly grants: FileGrants,
    private readonly installed: InstalledApps,
  ) {}

  @Post()
  @HttpCode(201)
  register(@Body() body: RegisterAppTokenDto, @Req() req: Req): AppIdentityResponse {
    if (callingApp(req) !== null) {
      throw new ForbiddenException("An app cannot start an app identity");
    }
    const caller = mustHaveCaller(req);
    if (body.appId === SYSTEM_GROUP) {
      throw new BadRequestException(`${SYSTEM_GROUP} is a group, not an app`);
    }
    if (this.installed.isGone(body.appId)) {
      throw new ForbiddenException(`${body.appId} is not installed`);
    }
    const identity: AppIdentity = {
      appId: body.appId,
      instanceId: body.instanceId,
      windowId: body.windowId ?? null,
      groups: groupsOf(this.dbs, body.appId),
    };
    if (this.tokens.register(body.token, caller.sid, identity) === "taken") {
      throw new ConflictException("That token is already registered");
    }
    return { app: identity };
  }

  @Delete("self")
  @HttpCode(204)
  revoke(@Req() req: Req): void {
    const app = callingApp(req);
    if (app === null) {
      throw new BadRequestException("This call carries no app token");
    }
    this.tokens.revoke(req.headers[APP_TOKEN_HEADER] as string);
    this.grants.revokeInstance(app.instanceId);
  }

  @Get("self")
  self(@Req() req: Req): AppIdentityResponse {
    return { app: callingApp(req) };
  }
}

function mustHaveCaller(req: Req): Caller {
  if (!req.caller) throw new ForbiddenException("No session");
  return req.caller;
}
