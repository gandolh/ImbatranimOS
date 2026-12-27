import { Module, OnModuleInit } from "@nestjs/common";
import { DesktopSessionsModule } from "../desktop-sessions/desktop-sessions.module";
import { DesktopSessions } from "../desktop-sessions/desktop-sessions.service";
import { FilesModule } from "../files/files.module";
import { PrefsModule } from "../prefs/prefs.module";
import { WaylandModule } from "../wayland/wayland.module";
import { LinuxAppsController } from "./linux-apps.controller";
import { LinuxAppUpdatesService } from "./linux-app-updates.service";
import { LinuxAppsService } from "./linux-apps.service";
import { SessionBusService } from "./session-bus.service";

/**
 * Installing Linux apps from Nix, and their Start entries. The Wayland
 * module says which desktop sessions are live: launches go into one, and
 * changes come only from one.
 */
@Module({
  imports: [WaylandModule, DesktopSessionsModule, PrefsModule, FilesModule],
  controllers: [LinuxAppsController],
  providers: [LinuxAppsService, LinuxAppUpdatesService, SessionBusService],
  exports: [LinuxAppsService],
})
export class LinuxAppsModule implements OnModuleInit {
  constructor(
    private readonly desktops: DesktopSessions,
    private readonly bus: SessionBusService,
  ) {}

  onModuleInit(): void {
    this.bus.kept.follow(this.desktops);
  }
}
