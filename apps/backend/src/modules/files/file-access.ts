import { required } from "../../lib/required";
import { ForbiddenException, Injectable } from "@nestjs/common";

import type { AppIdentity } from "../app-identity/app-identity.types";
import { FileGrants } from "../app-identity/file-grants.service";
import { ModeStore, type ModeOp } from "../app-identity/mode-store.service";
import type { EntryKind } from "../app-identity/modes";

export const FILE_NOT_GRANTED = "FILE_NOT_GRANTED";

export type Access = "user" | "mode" | "grant";

export type Shown = { root: string; path: string };

@Injectable()
export class FileAccess {
  constructor(
    private readonly modes: ModeStore,
    private readonly grants: FileGrants,
  ) {}

  how(app: AppIdentity | null, op: ModeOp, key: string): Access | null {
    if (app === null) return "user";
    if (this.modes.may(app, op, key)) return "mode";
    if (this.grants.covers(app, op, key)) return "grant";
    return null;
  }

  addOnly(app: AppIdentity | null, key: string): "folder" | "file" | null {
    if (app === null) return null;
    if (this.modes.may(app, "create", key)) return null;
    if (this.grants.covers(app, "write", key)) return null;
    return this.grants.addsAt(app, key);
  }

  assert(app: AppIdentity | null, op: ModeOp, key: string, shown: Shown): Access {
    const access = this.how(app, op, key);
    if (access !== null) return access;
    throw refusal(required(app, "the app"), op, shown);
  }

  made(app: AppIdentity | null, access: Access, key: string, kind: EntryKind): void {
    this.modes.create(access === "mode" ? app : null, key, kind);
  }

  moved(from: string, to: string): void {
    this.modes.move(from, to);
  }

  removed(key: string): void {
    this.modes.remove(key);
  }
}

export function addOnlyRefusal(app: AppIdentity, shown: Shown): Error {
  const where = `${shown.root}:${shown.path.replace(/^[/\\]+/, "")}`;
  return new ForbiddenException({
    statusCode: 403,
    error: "Forbidden",
    code: FILE_NOT_GRANTED,
    message: `${app.appId} may only add new files directly in the assets folder it was given, not make ${where} this way.`,
    root: shown.root,
    path: shown.path,
  });
}

function refusal(app: AppIdentity, op: ModeOp, shown: Shown): Error {
  const where = `${shown.root}:${shown.path.replace(/^[/\\]+/, "")}`;
  return new ForbiddenException({
    statusCode: 403,
    error: "Forbidden",
    code: FILE_NOT_GRANTED,
    message: `${app.appId} may not ${op} ${where}: it was not given it. Open it with the app, or pick it in the app's Open or Save dialog.`,
    root: shown.root,
    path: shown.path,
  });
}
