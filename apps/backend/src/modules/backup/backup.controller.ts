import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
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
import { BackupService, type RestoreState } from "./backup.service";
import { type BackupNotice, RestoreApplyDto } from "./dto/backup.dto";

const MAX_BACKUP_UPLOAD_BYTES = Number(process.env.BACKUP_MAX_UPLOAD_BYTES) || 4 * 1024 * 1024 * 1024;

/**
 * Back up and restore the home volume.
 *
 * Every route is authenticated by the global `SessionGuard`; none carries
 * `@Public()`. This is the most security-sensitive controller in the OS — the
 * download is the whole machine in one file — so it is worth writing down why
 * there is no second sign-in prompt on it: the archive contains nothing the
 * session cannot already read. `db.sqlite` sits inside the home volume and is
 * already reachable through `/api/files`. The only credential in it is the
 * owner's scrypt hash, and the session table stores only hashes of cookies, so
 * a copy yields no usable session. A re-prompt here would be theatre. Restore is different, and does require a typed
 * confirmation, because it is destructive rather than merely revealing.
 *
 * Settings' own (it acts as the user): an app's call is refused, since the
 * download holds every file and restore replaces them.
 */
@Controller("backup")
@UseGuards(UserOnlyGuard)
export class BackupController {
  private readonly logger = new Logger(BackupController.name);

  constructor(private readonly backup: BackupService) {}

  /** GET /api/backup/info → sizes and exclusions, before committing to a download */
  @Get("info")
  info() {
    return this.backup.info();
  }

  /**
   * GET /api/backup → streams `imbatranim-home-YYYY-MM-DD.tar.gz`.
   *
   * Chunked, with no `Content-Length`: the size is not known until tar has
   * finished, and buffering the archive to learn it would defeat the point.
   */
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

  /**
   * POST /api/backup/restore/inspect (multipart `file`) → what a restore would do.
   *
   * Two steps rather than one so the manifest, the date and the list of things
   * that would be replaced can be shown *before* the user commits — and so the
   * archive is uploaded once, not twice.
   */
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

  /** POST /api/backup/notice/claim → what the last start did about a restore, told to one desktop */
  @Post("notice/claim")
  @HttpCode(HttpStatus.OK)
  claimNotice(): { notice: BackupNotice | null } {
    return { notice: this.backup.claimNotice() };
  }

  /**
   * POST /api/backup/restore/apply { id, confirm: 'RESTORE' } → what was restored, once it is done.
   * An error has `retry: true` when the same id can be sent again, without another upload.
   */
  @Post("restore/apply")
  @HttpCode(HttpStatus.OK)
  async apply(@Body() dto: RestoreApplyDto, @Res({ passthrough: true }) res?: Response) {
    try {
      const result = await this.backup.apply(dto.id);
      if (res?.destroyed) this.backup.tellNextDesktop(result);
      return result;
    } catch (err) {
      throw this.backup.hasUpload(dto.id) ? this.withRetry(err) : err;
    }
  }

  /** The answer that `err` gets anyway, with `retry`. Nest gives an error of no kind it knows this answer, and logs it. */
  private withRetry(err: unknown): HttpException {
    if (err instanceof HttpException) {
      return new HttpException({ ...(err.getResponse() as object), retry: true }, err.getStatus(), { cause: err });
    }
    this.logger.error(err);
    const statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    const answer = new HttpException({ statusCode, message: "Internal server error", retry: true }, statusCode);
    // The system log takes this one, and the answer doesn't have it.
    answer.message = String(err);
    return answer;
  }

  /**
   * GET /api/backup/restore/:id → what became of the restore of that upload, for a page whose request was cut
   * by something in between. A restore ends every session, so a page that asks gets a 401 once the backup's
   * database is in.
   */
  @Get("restore/:id")
  restoreState(@Param("id") id: string): RestoreState {
    const state = this.backup.restoreState(id);
    if (state === null) throw new NotFoundException("No such restore");
    return state;
  }
}
