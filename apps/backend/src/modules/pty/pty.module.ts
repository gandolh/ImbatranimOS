import { Module } from "@nestjs/common";
import { WaylandModule } from "../wayland/wayland.module";
import { FilesModule } from "../files/files.module";
import { DesktopSessionsModule } from "../desktop-sessions/desktop-sessions.module";
import { PtyGateway } from "./pty.gateway";

/**
 * Terminal. A real login shell in a window, streamed over an
 * authenticated WebSocket. `LocalIdentityService` comes from the global IdentityModule (upgrade
 * auth + revocation). No controller — the transport is the `ws` upgrade
 * handler wired up in {@link PtyGateway}.
 */
@Module({
  imports: [WaylandModule, FilesModule, DesktopSessionsModule],
  providers: [PtyGateway],
})
export class PtyModule {}
