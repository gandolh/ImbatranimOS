import { Module } from "@nestjs/common";
import { AppIdentityModule } from "../app-identity/app-identity.module";
import { FileAccess } from "./file-access";
import { FilesController } from "./files.controller";
import { FilesService } from "./files.service";
import { GrantsController } from "./grants.controller";
import { TrashController } from "./trash.controller";
import { TrashService } from "./trash.service";
import { RecentController } from "./recent.controller";
import { RecentService } from "./recent.service";

@Module({
  imports: [AppIdentityModule],
  controllers: [FilesController, GrantsController, TrashController, RecentController],
  providers: [FilesService, FileAccess, TrashService, RecentService],
  exports: [FilesService, TrashService, RecentService],
})
export class FilesModule {}
