import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import { tmpdir } from "os";
import { pipeline } from "stream/promises";
import type { Response } from "express";
import { UserOnlyGuard } from "../app-identity/calling-app";
import { MulterExceptionFilter } from "../files/multer-exception.filter";
import { BackupService } from "./backup.service";
import { RestoreApplyDto } from "./dto/backup.dto";

const MAX_BACKUP_UPLOAD_BYTES = Number(process.env.BACKUP_MAX_UPLOAD_BYTES) || 4 * 1024 * 1024 * 1024;

@Controller("backup")
@UseGuards(UserOnlyGuard)
export class BackupController {
  constructor(private readonly backup: BackupService) {}

  @Get("info")
  info() {
    return this.backup.info();
  }

  @Get()
  async download(@Res() res: Response): Promise<void> {
    const backup = await this.backup.openBackupStream();
    res.setHeader("Content-Type", "application/gzip");
    res.setHeader("Content-Disposition", `attachment; filename="${backup.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Accel-Buffering", "no");

    try {
      await Promise.all([pipeline(backup.stream, res), backup.done]);
    } catch {
      res.destroy();
    } finally {
      await backup.dispose();
    }
  }

  @Post("restore/inspect")
  @UseFilters(MulterExceptionFilter)
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({ destination: tmpdir() }),
      limits: { fileSize: MAX_BACKUP_UPLOAD_BYTES },
    }),
  )
  inspect(@UploadedFile() file?: { path: string }) {
    if (!file) throw new BadRequestException("Choose a backup file to restore");
    return this.backup.inspect(file.path);
  }

  @Post("restore/apply")
  @HttpCode(HttpStatus.OK)
  async apply(@Body() dto: RestoreApplyDto) {
    return this.backup.apply(dto.id);
  }
}
