import { Module } from "@nestjs/common";

import { DesktopSessionsModule } from "../desktop-sessions/desktop-sessions.module";
import { DraftsController } from "./drafts.controller";
import { DraftsService } from "./drafts.service";

/** `system.drafts`: each app's unsaved text, kept beside the database for 30 days and left out of a backup. */
@Module({
  imports: [DesktopSessionsModule],
  controllers: [DraftsController],
  providers: [DraftsService],
})
export class DraftsModule {}
