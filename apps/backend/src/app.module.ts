import { Module, type DynamicModule } from "@nestjs/common";
import { ServeStaticModule } from "@nestjs/serve-static";
import { ConfigModule } from "./config/config.module";
import { DbModule } from "./db/db.module";
import { StickyNotesModule } from "./modules/sticky-notes/sticky-notes.module";
import { SystemModule } from "./modules/system/system.module";
import { PtyModule } from "./modules/pty/pty.module";
import { FilesModule } from "./modules/files/files.module";
import { IdentityModule } from "./modules/identity/identity.module";
import { AppIdentityModule } from "./modules/app-identity/app-identity.module";
import { AppDataModule } from "./modules/app-data/app-data.module";
import { DraftsModule } from "./modules/drafts/drafts.module";
import { GitModule } from "./modules/git/git.module";
import { HttpProxyModule } from "./modules/http-proxy/http-proxy.module";
import { ArchiveModule } from "./modules/archive/archive.module";
import { ClockModule } from "./modules/clock/clock.module";
import { CalendarModule } from "./modules/calendar/calendar.module";
import { ScheduleModule } from "./modules/schedule/schedule.module";
import { BackupModule } from "./modules/backup/backup.module";
import { LogsModule } from "./modules/logs/logs.module";
import { PrefsModule } from "./modules/prefs/prefs.module";
import { BrowserModule } from "./modules/browser/browser.module";
import { MarketplaceModule } from "./modules/marketplace/marketplace.module";
import { DesktopSessionsModule } from "./modules/desktop-sessions/desktop-sessions.module";
import { WaylandModule } from "./modules/wayland/wayland.module";
import { LinuxAppsModule } from "./modules/linux-apps/linux-apps.module";
import { ThumbnailsModule } from "./modules/thumbnails/thumbnails.module";
import { UpgradeRoutesModule } from "./upgrade-routes";
import { staticHeadersFor } from "./static-assets";

const staticModules: DynamicModule[] = process.env.STATIC_ROOT
  ? [
      ServeStaticModule.forRoot({
        rootPath: process.env.STATIC_ROOT,
        // A missing file is a 404, not the desktop's page: `serve-static` sends a file that exists before this list.
        exclude: ["/api/{*path}", "/licenses/{*path}", "/assets/{*path}", "/health"],
        serveStaticOptions: { setHeaders: staticHeadersFor(process.env.STATIC_ROOT) },
      }),
    ]
  : [];

@Module({
  imports: [
    ...staticModules,
    ConfigModule,
    DbModule,
    LogsModule,
    PrefsModule,
    IdentityModule,
    AppIdentityModule,
    AppDataModule,
    DraftsModule,
    UpgradeRoutesModule,
    StickyNotesModule,
    SystemModule,
    PtyModule,
    FilesModule,
    GitModule,
    HttpProxyModule,
    ArchiveModule,
    ThumbnailsModule,
    ClockModule,
    CalendarModule,
    ScheduleModule,
    BackupModule,
    BrowserModule,
    MarketplaceModule,
    DesktopSessionsModule,
    WaylandModule,
    LinuxAppsModule,
  ],
})
export class AppModule {}
