import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseFilters,
  UseInterceptors,
  BadRequestException,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { diskStorage } from "multer";
import type { Request, Response } from "express";
import { basename } from "path";
import { tmpdir } from "os";
import { pipeline } from "node:stream";
import * as fs from "fs/promises";
import type { AppIdentity } from "../app-identity/app-identity.types";
import { CallingApp } from "../app-identity/calling-app";
import { FilesService } from "./files.service";
import { TrashService } from "./trash.service";
import { MulterExceptionFilter } from "./multer-exception.filter";
import {
  WriteContentDto,
  CreateDirectoryDto,
  MoveDto,
  CopyDto,
  ListQueryDto,
  RootPathQueryDto,
  SearchQueryDto,
} from "./dto/files.dto";

const MAX_UPLOAD_BYTES = Number(process.env.FILES_MAX_UPLOAD_BYTES) || 100 * 1024 * 1024;

/**
 * The files API. Every route takes the calling app: none is the user (the
 * desktop, Files, the Terminal), who may do anything in the jail; an app may
 * do what its own modes allow and what its window was given (a file opened
 * with it, or one picked in the OS's dialog). See `FileAccess`.
 */
@Controller("files")
export class FilesController {
  constructor(
    private readonly filesService: FilesService,
    private readonly trashService: TrashService,
  ) {}

  /** GET /api/files?root=&path=  → Entry[] */
  @Get()
  list(@CallingApp() who: AppIdentity | null, @Query() q: ListQueryDto) {
    return this.filesService.list(q.root, q.path ?? "", who);
  }

  /**
   * GET /api/files/stat?root=&path= → Entry: one entry, for a file the caller
   * may read or a folder it may list.
   */
  @Get("stat")
  stat(@CallingApp() who: AppIdentity | null, @Query() q: RootPathQueryDto) {
    return this.filesService.stat(q.root, q.path, who);
  }

  /**
   * GET /api/files/search?root=&query=&content= → { items, truncated }
   *
   * Authed by the global SessionGuard (no `@Public()`). Jailed + bounded in
   * the service — see {@link FilesService.search}.
   */
  /**
   * Recursive size of a directory. Bounded like search — a huge tree returns a
   * floor with `truncated: true` rather than hanging. Consumed by Settings →
   * Storage and (per the file manager explorer parity work) file-manager Properties: one implementation,
   * two consumers.
   */
  @Get("size")
  dirSize(@CallingApp() who: AppIdentity | null, @Query() q: RootPathQueryDto) {
    return this.filesService.dirSize(q.root, q.path, who);
  }

  @Get("search")
  search(@CallingApp() who: AppIdentity | null, @Query() q: SearchQueryDto) {
    return this.filesService.search(
      q.root,
      q.query,
      {
        content: q.content,
        path: q.path,
        matches: q.matches,
      },
      who,
    );
  }

  /** GET /api/files/content?root=&path= → { path, content } (text) */
  @Get("content")
  content(@CallingApp() who: AppIdentity | null, @Query() q: RootPathQueryDto) {
    return this.filesService.readFile(q.root, q.path, who);
  }

  /**
   * GET /api/files/download?root=&path= → raw binary stream.
   *
   * Honors HTTP Range requests (206 Partial Content + Content-Range) so the
   * media player can seek: without this the browser only ever receives the
   * whole file from byte 0 and can't jump to an unbuffered position. The Files
   * "Download" button issues a plain (range-less) GET and still gets a 200.
   */
  @Get("download")
  async download(
    @CallingApp() who: AppIdentity | null,
    @Query() q: RootPathQueryDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { abs, size, version } = await this.filesService.statFile(q.root, q.path, who);
    res.setHeader("X-File-Version", version);
    const filename = basename(q.path);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${sanitizeHeaderFilename(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    );
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Accept-Ranges", "bytes");

    const range = parseRangeHeader(req.headers.range, size);
    if (range === "unsatisfiable") {
      res.setHeader("Content-Range", `bytes */${size}`);
      res.status(416).end();
      return;
    }
    if (range) {
      res.status(206);
      res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
      res.setHeader("Content-Length", range.end - range.start + 1);
      pipeline(this.filesService.openRange(abs, range.start, range.end), res, noop);
      return;
    }

    res.setHeader("Content-Length", size);
    pipeline(this.filesService.openFile(abs), res, noop);
  }

  /**
   * POST /api/files/upload  multipart: root, path, file → Entry
   *
   * With `replaced=trash` a file of that name goes to the Trash first. Only the user's
   * uploads into the home folder do that: the Trash is the home's.
   */
  @Post("upload")
  @UseFilters(MulterExceptionFilter)
  @UseInterceptors(
    FileInterceptor("file", {
      storage: diskStorage({ destination: tmpdir() }),
      limits: { fileSize: MAX_UPLOAD_BYTES },
    }),
  )
  async upload(
    @CallingApp() who: AppIdentity | null,
    @UploadedFile() file: { path: string; originalname: string },
    @Body("root") root: unknown,
    @Body("path") path: unknown = "",
    @Body("expected") expected: unknown = "",
    @Body("replaced") replaced: unknown = "",
  ) {
    if (!root || !file) {
      if (file) await fs.rm(file.path, { force: true });
      throw new BadRequestException("root and file required");
    }
    // A field that came twice is a list. No check before this one could delete the file.
    if (typeof root !== "string" || typeof path !== "string" || typeof expected !== "string") {
      await fs.rm(file.path, { force: true });
      throw new BadRequestException("root, path and expected may come once");
    }
    if (replaced !== "" && replaced !== "trash") {
      await fs.rm(file.path, { force: true });
      throw new BadRequestException('replaced may only be "trash", once');
    }
    const virtualPath = path || file.originalname;
    if (replaced === "trash" && root === "home" && who === null) {
      return this.filesService.uploadOver(root, virtualPath, file.path, this.trashService, expected || undefined);
    }
    return this.filesService.uploadFile(root, virtualPath, file.path, expected || undefined, who);
  }

  /** PUT /api/files/content  body: { root, path, content } → Entry */
  @Put("content")
  writeContent(@CallingApp() who: AppIdentity | null, @Body() dto: WriteContentDto) {
    return this.filesService.writeFile(dto.root, dto.path, dto.content, dto.expected, who);
  }

  /** POST /api/files/directory  body: { root, path } → Entry */
  @Post("directory")
  createDirectory(@CallingApp() who: AppIdentity | null, @Body() dto: CreateDirectoryDto) {
    return this.filesService.createDirectory(dto.root, dto.path, who);
  }

  /** POST /api/files/move  body: { root, from, to } → Entry */
  @Post("move")
  move(@CallingApp() who: AppIdentity | null, @Body() dto: MoveDto) {
    return this.filesService.move(dto.root, dto.from, dto.to, who);
  }

  /** POST /api/files/copy  body: { root, from, to, numbered? } → Entry */
  @Post("copy")
  copy(@CallingApp() who: AppIdentity | null, @Body() dto: CopyDto) {
    if (dto.numbered) return this.filesService.copyNumbered(dto.root, dto.from, dto.to, who);
    return this.filesService.copy(dto.root, dto.from, dto.to, who);
  }

  /** DELETE /api/files?root=&path= → 204 */
  /**
   * `?trash=1` moves the entry to the Trash instead of unlinking it; without
   * it the old permanent behaviour is unchanged, which is what Shift+Delete
   * and the `notes` root still use.
   */
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteItem(
    @CallingApp() who: AppIdentity | null,
    @Query() q: RootPathQueryDto,
    @Query("trash") trash?: string,
  ) {
    if (trash === "1" && q.root === "home") {
      const { key } = await this.filesService.check(who, "delete", q.root, q.path, { follow: false });
      await this.trashService.trash(q.path);
      this.filesService.forget(key);
      return;
    }
    await this.filesService.delete(q.root, q.path, who);
  }
}

function noop(): void {
  // intentionally empty
}

/** The name for a client that doesn't read `filename*`: a header holds plain ASCII, and a quote or a backslash would end or escape it. */
function sanitizeHeaderFilename(name: string): string {
  return name.replace(/[^\x20-\x7e]|["\\]/gu, "_");
}

function parseRangeHeader(
  header: string | undefined,
  size: number,
): { start: number; end: number } | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, startStr, endStr] = match;
  if (startStr === "" && endStr === "") return null;

  let start: number;
  let end: number;
  if (startStr === "") {
    const suffix = Number(endStr);
    if (suffix <= 0) return "unsatisfiable";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startStr);
    end = endStr === "" ? size - 1 : Math.min(Number(endStr), size - 1);
  }
  if (start > end || start >= size || start < 0) return "unsatisfiable";
  return { start, end };
}
