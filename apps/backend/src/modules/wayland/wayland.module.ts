import { Module } from "@nestjs/common";
import { WaylandGateway } from "./wayland.gateway";
import { WaylandHostService } from "./wayland-host.service";
import { SessionApps } from "./session-apps";

@Module({
  providers: [WaylandHostService, WaylandGateway, SessionApps],
  exports: [WaylandGateway, SessionApps],
})
export class WaylandModule {}
