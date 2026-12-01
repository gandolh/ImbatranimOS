import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Put,
  Query,
} from "@nestjs/common";
import { IsOptional, IsString, MaxLength, ValidateIf } from "class-validator";

import type { AppIdentity } from "../app-identity/app-identity.types";
import { CallingApp } from "../app-identity/calling-app";
import { MAX_DATA_PATH, kindOf } from "./app-data.paths";
import { AppDataService, type DataEntry, type DataFile } from "./app-data.service";

export const DATA_NEEDS_APP = "DATA_NEEDS_APP";

export class DataPathQuery {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_DATA_PATH)
  path?: string;
}

export class RemoveDataQuery extends DataPathQuery {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  expected?: string;
}

export class WriteDataDto {
  @IsString()
  @MaxLength(MAX_DATA_PATH)
  path!: string;

  @IsString()
  content!: string;

  @ValidateIf((_o, value) => value !== null && value !== undefined)
  @IsString()
  @MaxLength(128)
  expected?: string | null;
}

@Controller("system/data")
export class AppDataController {
  constructor(private readonly data: AppDataService) {}

  @Get(":kind/file")
  async read(
    @CallingApp() app: AppIdentity | null,
    @Param("kind") kind: string,
    @Query() q: DataPathQuery,
  ): Promise<DataFile> {
    const file = await this.data.read(needsApp(app), kindOf(kind), q.path ?? "");
    if (!file) throw new NotFoundException(`No ${q.path ?? ""} in the folder`);
    return file;
  }

  @Put(":kind/file")
  write(
    @CallingApp() app: AppIdentity | null,
    @Param("kind") kind: string,
    @Body() dto: WriteDataDto,
  ): Promise<{ path: string; version: string }> {
    return this.data.write(needsApp(app), kindOf(kind), dto.path, dto.content, dto.expected);
  }

  @Get(":kind/list")
  list(
    @CallingApp() app: AppIdentity | null,
    @Param("kind") kind: string,
    @Query() q: DataPathQuery,
  ): Promise<DataEntry[]> {
    return this.data.list(needsApp(app), kindOf(kind), q.path ?? "");
  }

  @Delete(":kind/file")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CallingApp() app: AppIdentity | null,
    @Param("kind") kind: string,
    @Query() q: RemoveDataQuery,
  ): Promise<void> {
    await this.data.remove(needsApp(app), kindOf(kind), q.path ?? "", q.expected);
  }
}

function needsApp(app: AppIdentity | null): AppIdentity {
  if (app) return app;
  throw new ForbiddenException({
    statusCode: 403,
    error: "Forbidden",
    code: DATA_NEEDS_APP,
    message: "Only an app has a data folder, and this call carries no app token",
  });
}
