import { Module } from "@nestjs/common";
import { DesktopLayouts } from "./desktop-layouts.service";
import { DesktopSessionsController } from "./desktop-sessions.controller";
import { DesktopSessions } from "./desktop-sessions.service";

/** Which desktops run something, how long each is kept once its tab went, what ends one, and its windows. */
@Module({
  controllers: [DesktopSessionsController],
  providers: [DesktopSessions, DesktopLayouts],
  exports: [DesktopSessions, DesktopLayouts],
})
export class DesktopSessionsModule {}
