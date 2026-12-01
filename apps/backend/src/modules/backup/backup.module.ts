import { Module } from "@nestjs/common";
import { AppDataModule } from "../app-data/app-data.module";
import { ArchiveModule } from "../archive/archive.module";
import { FilesModule } from "../files/files.module";
import { BackupController } from "./backup.controller";
import { BackupService } from "./backup.service";

@Module({
  imports: [FilesModule, ArchiveModule, AppDataModule],
  controllers: [BackupController],
  providers: [BackupService],
})
export class BackupModule {}
