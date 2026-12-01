import { Module } from "@nestjs/common";
import { WaylandModule } from "../wayland/wayland.module";
import { FilesModule } from "../files/files.module";
import { PtyGateway } from "./pty.gateway";

@Module({
  imports: [WaylandModule, FilesModule],
  providers: [PtyGateway],
})
export class PtyModule {}
