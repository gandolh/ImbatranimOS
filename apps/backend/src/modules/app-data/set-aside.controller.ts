import { Body, Controller, Delete, Get, Post, UseGuards } from "@nestjs/common";
import { IsString, MaxLength } from "class-validator";

import { UserOnlyGuard } from "../app-identity/calling-app";
import { SetAsideService, type SetAsideStatus } from "./set-aside.service";

export class DownloadSetAsideDto {
  @IsString()
  @MaxLength(32)
  root!: string;

  @IsString()
  @MaxLength(4096)
  path!: string;
}

@Controller("system/old-data")
@UseGuards(UserOnlyGuard)
export class SetAsideController {
  constructor(private readonly setAside: SetAsideService) {}

  @Get()
  status(): Promise<SetAsideStatus> {
    return this.setAside.status();
  }

  @Post("download")
  download(@Body() dto: DownloadSetAsideDto): Promise<{ path: string; files: number }> {
    return this.setAside.download(dto.root, dto.path);
  }

  @Delete()
  cleanOut(): Promise<{ dropped: string[] }> {
    return this.setAside.cleanOut();
  }
}
