import { Module } from "@nestjs/common";
import { DesktopSessionsController } from "./desktop-sessions.controller";
import { DesktopSessions } from "./desktop-sessions.service";

/** Which desktops run something, how long each is kept once its tab went, and what ends one. */
@Module({
  controllers: [DesktopSessionsController],
  providers: [DesktopSessions],
  exports: [DesktopSessions],
})
export class DesktopSessionsModule {}
