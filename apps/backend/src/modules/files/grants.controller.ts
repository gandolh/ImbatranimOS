import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import * as fs from "fs/promises";
import { dirname, join } from "path";

import { SYSTEM_GROUP, type AppIdentity } from "../app-identity/app-identity.types";
import { APP_ID, INSTANCE_ID } from "../app-identity/app-tokens.controller";
import { CallingApp, requireUser } from "../app-identity/calling-app";
import { FileGrants, type GrantKind } from "../app-identity/file-grants.service";
import type { ModeOp } from "../app-identity/mode-store.service";
import { FilesService } from "./files.service";
import { RecentService } from "./recent.service";

const ROOTS = ["home", "notes"] as const;

export class GrantFileDto {
  /** The running copy given the file: its window's id. */
  @IsString()
  @Matches(INSTANCE_ID)
  instanceId!: string;

  /** The app that copy runs; the grant holds only for that app. */
  @IsString()
  @Matches(APP_ID)
  appId!: string;

  @IsIn(ROOTS)
  root!: string;

  /** Root-relative; `''` is the root itself (a folder picked at the top). */
  @IsString()
  @MaxLength(1024)
  path!: string;

  /**
   * What the caller expects to give: the Open and Save dialogs give a file,
   * the folder chooser a folder. Absent, what is there decides.
   */
  @IsOptional()
  @IsIn(["file", "folder"])
  expect?: "file" | "folder";

  /**
   * Also give the file's folder to read (list it, read the files directly in
   * it): an open the OS makes for an app that declares it reads the opened
   * file's folder. The user's alone; skipped when the folder isn't there yet.
   */
  @IsOptional()
  @IsBoolean()
  withFolder?: boolean;

  /**
   * Also let the copy add to an `assets/` folder beside the file: make it,
   * list it, read and make new files in it, never write over or remove
   * one. An open the OS makes for an app that declares it attaches files
   * under `assets/`. The user's alone; skipped when the file's folder isn't
   * there yet, when `assets` there is anything but a folder, or when either
   * is another app's.
   */
  @IsOptional()
  @IsBoolean()
  withAssets?: boolean;
}

export class GrantAgainDto {
  /** The window that came back. */
  @IsString()
  @Matches(INSTANCE_ID)
  instanceId!: string;

  @IsString()
  @Matches(APP_ID)
  appId!: string;

  /** The id that window had before the page loaded. The folder comes from the grant kept for it, never from the call. */
  @IsString()
  @Matches(INSTANCE_ID)
  from!: string;
}

/** True when nothing is at `path` yet or a real folder is; false for a file and for any link, one to nothing too. */
async function canBeFolder(path: string): Promise<boolean> {
  const there = await fs.lstat(path).catch(() => null);
  return there === null || there.isDirectory();
}

/**
 * `/api/files/grants`: how a running copy of an app is given a file.
 *
 * - `POST` gives `instanceId` the path. Made as the user, it is the OS giving
 *   it: core calls it as it opens a file with an app (Files, Start's recent
 *   files, Open With) and once a pick in its Open, Save or folder dialog
 *   settles. Made with an app's token, it is that app handing on what it
 *   holds (opening a file it has in another app, or in another window of its
 *   own), and the app must hold it itself: read and write on a file, listing
 *   and writing on a folder, or making a file not there yet; a file it may
 *   only read goes on to read only. One more: an
 *   app may give a window of its own a file or a folder among its own
 *   recents (Git GUI's repositories are folders), so it reopens one in a new
 *   window as Start's recents would. Core makes an
 *   app's `openApp` this way, with the app's token, so an app can't open
 *   itself with a path to be given it.
 * - `POST again` gives a window that came back after a reload, or in the next
 *   tab, the folder its window had before: the newest `listing` of that id and
 *   that app, and nothing when there is none or the folder is gone. With it
 *   comes that window's newest `assets`, when it lies directly in that folder,
 *   neither is another app's by now, and a real folder or nothing is there:
 *   one not made yet, or removed since, is made by the first upload into it,
 *   never by this call. The user's alone.
 * - `DELETE :instanceId` ends what a copy was given: its window closed. The
 *   user's alone.
 *
 * What is there decides the grant: a folder is given with everything under
 * it, a file (or a path with nothing there yet, a Save as) by itself. With
 * `withFolder`, a file's folder is given to read as well (a `listing`), which
 * only the OS gives: an app's own open never gets the folder. `withAssets`
 * likewise gives the `assets/` folder beside the file to add to.
 */
@Controller("files/grants")
export class GrantsController {
  constructor(
    private readonly files: FilesService,
    private readonly grants: FileGrants,
    private readonly recent: RecentService,
  ) {}

  @Post()
  @HttpCode(204)
  async grant(@CallingApp() who: AppIdentity | null, @Body() dto: GrantFileDto): Promise<void> {
    if (dto.appId === SYSTEM_GROUP) {
      throw new BadRequestException(`${SYSTEM_GROUP} is a group, not an app`);
    }
    const { abs, key } = await this.files.resolveSafe(dto.root, dto.path);
    const stat = await fs.stat(abs).catch(() => null);
    if (stat && !stat.isFile() && !stat.isDirectory()) {
      throw new BadRequestException("Only a file or a folder can be given");
    }
    const kind: GrantKind = stat?.isDirectory() ? "folder" : "file";
    if (!stat && dto.expect === "folder") {
      throw new NotFoundException("There is no folder there");
    }
    if (dto.withFolder && who !== null) {
      throw new ForbiddenException(`${who.appId} may not give a file's folder: only the OS does`);
    }
    if (dto.withAssets && who !== null) {
      throw new ForbiddenException(`${who.appId} may not give the assets folder beside a file: only the OS does`);
    }
    if ((dto.withFolder || dto.withAssets) && kind !== "file") {
      throw new BadRequestException("Only a file comes with its folder");
    }
    if (dto.expect !== undefined && dto.expect !== kind) {
      throw new BadRequestException(kind === "folder" ? "That is a folder" : "That is not a folder");
    }
    let given: GrantKind = kind;
    if (who !== null) given = this.handOn(who, dto, key, kind, stat !== null);
    const target = { instanceId: dto.instanceId, appId: dto.appId };
    this.grants.grant(target, key, given);
    if (!dto.withFolder && !dto.withAssets) return;
    const there = await fs.stat(dirname(abs)).catch(() => null);
    if (dirname(key) === key || !there?.isDirectory()) return;
    if (dto.withFolder) this.grants.grant(target, dirname(key), "listing");
    if (dto.withAssets) {
      const assetsKey = join(dirname(key), "assets");
      if (
        (await canBeFolder(join(dirname(abs), "assets"))) &&
        !this.grants.ownedByAnother(dto.appId, [dirname(key), assetsKey])
      ) {
        this.grants.grant(target, assetsKey, "assets");
      }
    }
  }

  @Post("again")
  @HttpCode(204)
  async again(@CallingApp() who: AppIdentity | null, @Body() dto: GrantAgainDto): Promise<void> {
    requireUser(who, "give a window the folder it had before");
    const folder = this.grants.newestListing(dto.from, dto.appId);
    if (folder === null) return;
    const there = await fs.stat(folder).catch(() => null);
    if (!there?.isDirectory()) return;
    const target = { instanceId: dto.instanceId, appId: dto.appId };
    this.grants.grant(target, folder, "listing");
    const assets = this.grants.newestAssets(dto.from, dto.appId, folder);
    if (assets === null || this.grants.ownedByAnother(dto.appId, [folder, assets])) return;
    if (await canBeFolder(assets)) this.grants.grant(target, assets, "assets");
  }

  /**
   * What an app may hand on of `key`: what it holds, never more. A file it
   * may read and write goes on whole; one it may only read (one beside a
   * file it was opened with) goes on read only. Beyond what it holds, a
   * window of its own may be given one of its own recent files, no more
   * than it could do to it when it recorded it, or a folder among its own
   * recents (one the OS opened with it, or one it recorded while it held
   * the folder whole). Anything else is refused, naming the path.
   */
  private handOn(who: AppIdentity, dto: GrantFileDto, key: string, kind: GrantKind, exists: boolean): GrantKind {
    const mine = who.appId === dto.appId;
    if (kind === "file" && exists) {
      const canRead = this.files.can(who, "read", key) !== null;
      const canWrite = this.files.can(who, "write", key) !== null;
      if (canRead && canWrite) return "file";
      const recent = mine ? this.recent.ownRecent(dto.root, dto.path, who.appId) : null;
      if (recent?.kind === "file") return recent.writable ? "file" : "read";
      this.files.assertCan(who, "read", key, dto.root, dto.path);
      return "read";
    }
    if (kind === "folder" && mine && this.recent.ownRecent(dto.root, dto.path, who.appId)?.kind === "folder") {
      return "folder";
    }
    const ops: ModeOp[] = kind === "folder" ? ["list", "write"] : ["create"];
    for (const op of ops) {
      this.files.assertCan(who, op, key, dto.root, dto.path);
    }
    return kind;
  }

  @Delete(":instanceId")
  @HttpCode(204)
  revoke(@CallingApp() who: AppIdentity | null, @Param("instanceId") instanceId: string): void {
    requireUser(who, "end what a window was given");
    if (!INSTANCE_ID.test(instanceId)) {
      throw new BadRequestException("Not an instance id");
    }
    this.grants.revokeInstance(instanceId);
  }
}
