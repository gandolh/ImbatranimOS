import { Module } from "@nestjs/common";

import { FilesModule } from "../files/files.module";
import { ThumbnailsController } from "./thumbnails.controller";
import { ThumbnailsService } from "./thumbnails.service";

/** Small versions of pictures, for a folder's worth of them on one screen. */
@Module({
  imports: [FilesModule],
  controllers: [ThumbnailsController],
  providers: [ThumbnailsService],
})
export class ThumbnailsModule {}
