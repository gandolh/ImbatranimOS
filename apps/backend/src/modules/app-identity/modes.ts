import { SYSTEM_GROUP, type AppIdentity } from "./app-identity.types";

export const S_ISUID = 0o4000;
export const S_ISGID = 0o2000;
export const S_ISVTX = 0o1000;
export const MODE_MASK = 0o7777;

export const R = 4;
export const W = 2;
export const X = 1;

export type EntryKind = "file" | "directory";

export interface ModeEntry {
  readonly owner: string | null;
  readonly group: string;
  readonly mode: number;
}

export const IMPLIED_DIRECTORY: ModeEntry = Object.freeze({
  owner: null,
  group: SYSTEM_GROUP,
  mode: 0o711,
});

export const IMPLIED_FILE: ModeEntry = Object.freeze({
  owner: null,
  group: SYSTEM_GROUP,
  mode: 0o600,
});

export const PRIVATE_FILE_MODE = 0o600;
export const PRIVATE_DIRECTORY_MODE = 0o700;
export const SHARED_FILE_MODE = 0o660;
export const SHARED_DIRECTORY_MODE = 0o770;

export function impliedEntry(kind: EntryKind): ModeEntry {
  return kind === "directory" ? IMPLIED_DIRECTORY : IMPLIED_FILE;
}

export function classBits(identity: AppIdentity, entry: ModeEntry): number {
  if (entry.owner === identity.appId) return (entry.mode >> 6) & 7;
  if (identity.groups.includes(entry.group)) return (entry.mode >> 3) & 7;
  return entry.mode & 7;
}

export function permits(identity: AppIdentity | null, entry: ModeEntry, want: number): boolean {
  if (identity === null) return true;
  return (classBits(identity, entry) & want) === want;
}

export function newEntry(
  identity: AppIdentity | null,
  parent: ModeEntry,
  kind: EntryKind,
  mode?: number,
): ModeEntry | null {
  const inherits = (parent.mode & S_ISGID) !== 0;
  if (identity === null && !inherits) return null;
  const shared = kind === "directory" ? SHARED_DIRECTORY_MODE : SHARED_FILE_MODE;
  const own = kind === "directory" ? PRIVATE_DIRECTORY_MODE : PRIVATE_FILE_MODE;
  const base = mode ?? (identity === null ? shared : own);
  assertMode(base);
  const setgid = inherits && kind === "directory" ? S_ISGID : 0;
  return {
    owner: identity?.appId ?? null,
    group: inherits ? parent.group : (identity?.appId ?? SYSTEM_GROUP),
    mode: base | setgid,
  };
}

export function assertMode(mode: number): void {
  if (!Number.isInteger(mode) || mode < 0 || mode > MODE_MASK) {
    throw new RangeError(`A mode is an integer from 0 to 0o7777, not ${mode}`);
  }
}

export function formatMode(mode: number): string {
  assertMode(mode);
  const triplet = (bits: number, special: boolean, letter: "s" | "t") =>
    (bits & R ? "r" : "-") +
    (bits & W ? "w" : "-") +
    (special ? (bits & X ? letter : letter.toUpperCase()) : bits & X ? "x" : "-");
  return (
    triplet((mode >> 6) & 7, (mode & S_ISUID) !== 0, "s") +
    triplet((mode >> 3) & 7, (mode & S_ISGID) !== 0, "s") +
    triplet(mode & 7, (mode & S_ISVTX) !== 0, "t")
  );
}

export function parseMode(text: string): number {
  if (!/^([r-][w-][xsS-])([r-][w-][xsS-])([r-][w-][xtT-])$/.test(text)) {
    throw new RangeError(`Not a mode: ${text}`);
  }
  let mode = 0;
  const specials = [S_ISUID, S_ISGID, S_ISVTX];
  for (let i = 0; i < 3; i++) {
    const [r, w, x] = text.slice(i * 3, i * 3 + 3);
    let bits = 0;
    if (r === "r") bits |= R;
    if (w === "w") bits |= W;
    if (x === "x" || x === "s" || x === "t") bits |= X;
    if (x === "s" || x === "S" || x === "t" || x === "T") mode |= specials[i];
    mode |= bits << ((2 - i) * 3);
  }
  return mode;
}
