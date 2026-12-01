import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Put } from "@nestjs/common";

import { BrowserProfileService } from "./browser-profile.service";
import { BrowserProxyServer } from "./browser-proxy.server";
import { PutBrowserProfileDto } from "./dto/browser-profile.dto";

@Controller("browser")
export class BrowserController {
  constructor(
    private readonly proxy: BrowserProxyServer,
    private readonly profile: BrowserProfileService,
  ) {}

  @Get("config")
  config(): { origin: string | null } {
    return { origin: this.proxy.origin };
  }

  @Get("profile")
  read() {
    return this.profile.read();
  }

  @Put("profile")
  @HttpCode(HttpStatus.NO_CONTENT)
  write(@Body() dto: PutBrowserProfileDto): void {
    this.profile.write(dto.jar);
  }

  @Delete("profile")
  @HttpCode(HttpStatus.NO_CONTENT)
  clear(): void {
    this.profile.clear();
  }
}
