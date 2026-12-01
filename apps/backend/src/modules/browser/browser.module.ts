import { Module } from "@nestjs/common";

import { BrowserController } from "./browser.controller";
import { BrowserProfileService } from "./browser-profile.service";
import { BrowserProxyServer } from "./browser-proxy.server";

@Module({
  controllers: [BrowserController],
  providers: [BrowserProxyServer, BrowserProfileService],
})
export class BrowserModule {}
