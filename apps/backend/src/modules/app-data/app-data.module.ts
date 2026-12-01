import { Module } from "@nestjs/common";

import { AppIdentityModule } from "../app-identity/app-identity.module";
import { FilesModule } from "../files/files.module";
import { AppDataController } from "./app-data.controller";
import { AppDataService } from "./app-data.service";
import { DataMovesService } from "./data-moves.service";
import { SetAsideController } from "./set-aside.controller";
import { SetAsideService } from "./set-aside.service";

@Module({
  imports: [AppIdentityModule, FilesModule],
  controllers: [AppDataController, SetAsideController],
  providers: [AppDataService, DataMovesService, SetAsideService],
  exports: [AppDataService, DataMovesService],
})
export class AppDataModule {}
