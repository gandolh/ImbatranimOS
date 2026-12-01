import { BadRequestException } from "@nestjs/common";
import { join, resolve } from "path";
import * as os from "os";

import { SYSTEM_GROUP } from "../app-identity/app-identity.types";

export const DATA_KINDS = ["config", "data", "state", "cache"] as const;
export type DataKind = (typeof DATA_KINDS)[number];

export const DEFAULT_DATA_KIND: DataKind = "data";

export const KIND_DIRS: Readonly<Record<DataKind, string>> = Object.freeze({
  config: ".config",
  data: ".local/share",
  state: ".local/state",
  cache: ".cache",
});

export const VENDOR_DIR = "imbatranim";

export const MAX_DATA_PATH = 512;

export const MAX_DATA_BYTES = 5 * 1024 * 1024;

const APP_ID = /^[a-z][a-z0-9-]{1,39}$/;

export function isDataKind(value: unknown): value is DataKind {
  return typeof value === "string" && (DATA_KINDS as readonly string[]).includes(value);
}

export function kindOf(raw: string | undefined): DataKind {
  if (raw === undefined || raw === "") return DEFAULT_DATA_KIND;
  if (!isDataKind(raw)) {
    throw new BadRequestException(`Unknown data kind: ${raw.slice(0, 40)}. It is one of ${DATA_KINDS.join(", ")}`);
  }
  return raw;
}

export function homeRoot(): string {
  return resolve(process.env.FILES_ROOT || os.homedir());
}

export function folderOf(appId: string, kind: DataKind, home = homeRoot()): string {
  if (!APP_ID.test(appId) || appId === SYSTEM_GROUP) {
    throw new Error(`Not an app id: ${appId}`);
  }
  return join(home, KIND_DIRS[kind], VENDOR_DIR, appId);
}

export const MAX_DATA_NAME_BYTES = 200;

export function normaliseDataPath(raw: unknown, allowRoot = false): string {
  if (typeof raw !== "string" || raw.length > MAX_DATA_PATH) {
    throw new BadRequestException(`A data path is a string of at most ${MAX_DATA_PATH} characters`);
  }
  if (raw.includes("\0") || raw.includes("\\")) {
    throw new BadRequestException("A data path has no NUL or backslash");
  }
  const segments = raw.split("/").filter((s) => s !== "" && s !== ".");
  if (segments.includes("..")) {
    throw new BadRequestException("A data path can't leave the app's folder");
  }
  if (segments.some((s) => Buffer.byteLength(s) > MAX_DATA_NAME_BYTES)) {
    throw new BadRequestException(`A name in a data path is at most ${MAX_DATA_NAME_BYTES} bytes`);
  }
  const path = segments.join("/");
  if (path === "" && !allowRoot) {
    throw new BadRequestException("Name a file inside the folder");
  }
  return path;
}

export const STAGED_NAME = /^\..+\.imbatranim-[0-9a-f-]{36}\.part$/;
