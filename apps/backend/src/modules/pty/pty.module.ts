import { Module } from "@nestjs/common";
import { WaylandModule } from "../wayland/wayland.module";
import { FilesModule } from "../files/files.module";
import { DesktopSessionsModule } from "../desktop-sessions/desktop-sessions.module";
import { ClosedShellsController } from "./closed-shells.controller";
import { PtyGateway } from "./pty.gateway";

/**
 * Terminal. A real login shell in a window, streamed over an
 * authenticated WebSocket. `LocalIdentityService` comes from the global IdentityModule (upgrade
 * auth + revocation). The transport is the `ws` upgrade handler wired up in {@link PtyGateway}. The one route is for a
 * window that was closed without a connection.
 */
@Module({
  imports: [WaylandModule, FilesModule, DesktopSessionsModule],
  controllers: [ClosedShellsController],
  providers: [PtyGateway],
})
export class PtyModule {}
