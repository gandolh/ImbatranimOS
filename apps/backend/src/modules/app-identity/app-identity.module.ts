import { Module } from "@nestjs/common";

import { AppTokensController } from "./app-tokens.controller";
import { FileGrants } from "./file-grants.service";
import { InstalledApps } from "./installed-apps";
import { ModeStore } from "./mode-store.service";

@Module({
  controllers: [AppTokensController],
  providers: [ModeStore, FileGrants, InstalledApps],
  exports: [ModeStore, FileGrants, InstalledApps],
})
export class AppIdentityModule {}
