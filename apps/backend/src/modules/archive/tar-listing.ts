import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import { execFile } from "child_process";
import { StringDecoder } from "string_decoder";
import { childEnv } from "../../child-env";

export interface TarEntry {
  /** As `tar` prints it. GNU's escapes a line break in it, busybox's doesn't. */
  name: string;
  kind: "folder" | "file" | "link" | "second name" | "other";
  /** Who may read, write and enter it. The special bits are left out, as `tar` leaves them out for an ordinary user. */
  mode: number;
  size: number;
  /** What a link points to, or the name a second name stands for. */
  target: string;
}

type Reading = Omit<TarEntry, "name"> & { continues: boolean };

const KINDS: Partial<Record<string, TarEntry["kind"]>> = { d: "folder", "-": "file", l: "link", h: "second name" };
const TARGET = /^(?: -> | link to )([^]*)$/;
/**
 * The size and the time, which stand right before the name. GNU tar prints a time it can't
 * write as a date as a bare number.
 */
const BEFORE_THE_NAME = /\s(\d+)(?:,\s*\d+)?\s+(?:[-+]?\d+-\d\d-\d\d\s+\d\d:\d\d(?::\d\d)?|-?\d+)$/;
const LONGEST_BEFORE_THE_NAME = 80;
/** A path has 4,096 bytes at most, and a line can hold two of them with every character escaped. */
const LONGEST_LINE = 40_000;

interface Limits {
  timeout: number;
  maxBytes?: number;
  maxLines?: number;
  tooManyLines?: () => Error;
}

/**
 * Give `take` the lines that `tar` writes, one by one: a list of 200,000 names is longer than one would keep whole. Only
 * `\n` ends a line, because a name may have an `\r` in it. `tar` is stopped as soon as there is more than the limits
 * allow.
 */
export function eachLineOfTar(
  args: string[],
  { timeout, maxBytes = Infinity, maxLines = Infinity, tooManyLines = () => tooMany(maxLines) }: Limits,
  take: (line: string) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let lines = 0;
    // A letter of several bytes may come in two pieces.
    const letters = new StringDecoder("utf8");
    let begun = "";
    let bytes = 0;
    let refusal: Error | undefined;
    const tar = execFile(
      "tar",
      args,
      { timeout, env: childEnv(), encoding: "buffer" },
      (err: Error | null, _, stderr) => {
        if (refusal) reject(refusal);
        else if (err) reject(Object.assign(err, { stderr: stderr.toString() }));
        else resolve();
      },
    );
    const stop = (why: Error): void => {
      refusal = why;
      tar.kill();
    };
    const read = (piece: Buffer): void => {
      bytes += piece.length;
      const ended = (begun + letters.write(piece)).split("\n");
      begun = ended.pop() ?? "";
      lines += ended.length;
      if (lines > maxLines) stop(tooManyLines());
      else if (begun.length > LONGEST_LINE || ended.some((line) => line.length > LONGEST_LINE)) {
        stop(new BadRequestException("Refusing an archive with a name that is too long for any file"));
      } else if (bytes > maxBytes) {
        // As `execFile` says it, so that whoever asked takes it for a failure of `tar`.
        stop(Object.assign(new Error(`tar listed more than ${maxBytes} bytes`), { cmd: "tar" }));
      } else {
        for (const line of ended) take(line);
      }
    };
    // `execFile` has a listener of its own, which would keep the whole list.
    tar.stdout?.removeAllListeners("data").on("data", read);
  });
}

/**
 * What an archive holds, from two listings by the program that unpacks it. The short one
 * has the names and nothing else, so it says where in a line of the long one the name is:
 * a name, an owner and a link's target may each look like the rest of a line.
 */
export async function readTarListing(
  archiveAbs: string,
  compression: string,
  { maxEntries, ...limits }: { timeout: number; maxBytes: number; maxEntries: number },
): Promise<{ lines: string[]; entries: TarEntry[] }> {
  const lines: string[] = [];
  await eachLineOfTar([`-t${compression}f`, archiveAbs], { ...limits, maxLines: maxEntries }, (line) =>
    lines.push(ownCopy(line)),
  );

  const entries: TarEntry[] = [];
  let read = 0;
  let readable = true;
  const noMore = { ...limits, maxLines: lines.length, tooManyLines: unreadable };
  await eachLineOfTar([`-tv${compression}f`, archiveAbs], noMore, (line) => {
    if (readable) readable = addEntry(entries, lines[read], line);
    read++;
  });
  // A line break in an owner or in a target adds a line to the long listing only.
  if (!readable || read !== lines.length) throw unreadable();
  return { lines, entries };
}

/** Add what a line of the long listing says about `name`. False when it can't be told, or could mean two things. */
function addEntry(entries: TarEntry[], name: string, line: string): boolean {
  const last = entries.at(-1);
  const readings = readingsOf(name, line, last);
  if (readings.length !== 1) return false;
  const [{ continues, target, ...rest }] = readings;
  const entry = { ...rest, target: ownCopy(target) };
  if (last && continues) Object.assign(last, entry, { name: `${last.name}\n${name}` });
  else entries.push({ name, ...entry });
  return true;
}

/** The same letters by themselves. A piece of a string keeps the whole string in memory, with all that is around it. */
function ownCopy(piece: string): string {
  return Buffer.from(piece).toString();
}

/** Every way to read `line` as the one that ends with, or goes on with, `name`. */
function readingsOf(name: string, line: string, last: TarEntry | undefined): Reading[] {
  const readings: Reading[] = [];
  const read = (rest: string, letter: string, mode: number, size: number, continues: boolean): void => {
    const target = TARGET.exec(rest)?.[1];
    if (rest !== "" && target === undefined) return;
    const kind = KINDS[letter] ?? "other";
    readings.push({
      kind: kind === "file" && target !== undefined ? "second name" : kind,
      mode,
      size,
      target: target ?? "",
      continues,
    });
  };
  if (last && line.startsWith(name)) {
    const letter = Object.keys(KINDS).find((key) => KINDS[key] === last.kind) ?? "";
    read(line.slice(name.length), letter, last.mode, last.size, true);
  }
  for (let at = line.indexOf(` ${name}`); at !== -1; at = line.indexOf(` ${name}`, at + 1)) {
    const size = BEFORE_THE_NAME.exec(line.slice(Math.max(0, at - LONGEST_BEFORE_THE_NAME), at))?.[1];
    if (size !== undefined) read(line.slice(at + 1 + name.length), line[0], modeOf(line), Number(size), false);
  }
  return readings;
}

/** `drwxr-x--x` is 0751. An `s` or a `t` is an `x` with a special bit, and an `S` or a `T` is that bit alone. */
function modeOf(line: string): number {
  return [...line.slice(1, 10)].reduce((mode, letter) => mode * 2 + (/[-ST]/.test(letter) ? 0 : 1), 0);
}

/**
 * The folders that their owner can't list, enter or write into, and the ones above them, each with the mode it has in
 * the archive. A folder that comes twice has the mode of the last one, and one that no entry names has a new folder's.
 */
export function closedFolders(folders: readonly { path: string; mode: number }[]): Map<string, number> {
  const listed = new Map(folders.map(({ path, mode }) => [path, mode]));
  const found = new Map<string, number>();
  for (const { path, mode } of folders) {
    if ((mode & 0o700) === 0o700) continue;
    for (let at = path; at !== "" && !found.has(at); at = at.slice(0, Math.max(at.lastIndexOf("/"), 0))) {
      found.set(at, listed.get(at) ?? 0o777);
    }
  }
  return found;
}

function unreadable(): BadRequestException {
  return new BadRequestException("The archive's list of contents could not be read");
}

/**
 * The parts of a member's name. Only `/` parts them: a backslash is a letter, as it is on
 * the disk. Refuses an absolute name and one that climbs out with `..`, by the text alone:
 * nothing on the disk is looked at.
 */
export function entrySegments(entryName: string): string[] {
  let end = entryName.length;
  while (entryName[end - 1] === "/") end--;
  const name = entryName.slice(0, end);
  if (name.length === 0) return [];
  if (name.includes("\0")) {
    throw new BadRequestException("Invalid entry name (NUL byte)");
  }
  if (name.startsWith("/")) {
    throw new BadRequestException(`Refusing absolute archive entry: ${name}`);
  }
  const segs = name.split(/\/+/);
  if (segs.some((s) => s === "..")) {
    throw new BadRequestException(`Refusing archive entry that escapes the destination: ${name}`);
  }
  return segs;
}

/** An empty part of a path, or one that is only a dot. */
const NEEDLESS_PART = /(?:^|\/)\.?(?:\/|$)/;

/**
 * The path a name means: `./a//b/./c/` is `a/b/c`. Empty for the archive's own root. One
 * that starts at the disk's root keeps its slash, so it is never taken for one inside.
 *
 * Most names need only a cut at their ends, and that copies nothing.
 */
export function entryPath(name: string): string {
  const inside = name.slice(name.startsWith("./") ? 2 : 0, name.endsWith("/") ? -1 : undefined);
  if (!NEEDLESS_PART.test(inside)) return inside;
  const path = name
    .split("/")
    .filter((part) => part !== "" && part !== ".")
    .join("/");
  return path !== "" && name.startsWith("/") ? `/${path}` : path;
}

/** A file or a folder that unpacking makes. `entry` is null for a folder no entry names. */
interface Place {
  entry: "file" | "link" | "other" | null;
  /** What a link is and where it leads. */
  link: string;
  inside: Map<string, Place> | null;
}

/**
 * Refuse names that could make `tar` write through a link of the archive's own, and more
 * files and folders than `maxEntries`, with the folders `tar` makes by itself. Returns how
 * many there will be.
 *
 * A link must not share its path with another entry, and nothing may lie below a link. A
 * second name for a link is a link too. `tar` writes none of these for a folder it packs;
 * the same link twice is a folder packed twice.
 */
export function refuseUnsafeEntries(entries: readonly TarEntry[], maxEntries: number): number {
  const root: Place = { entry: "other", link: "", inside: null };
  let made = 0;
  const find = (path: string): Place | undefined => {
    let place: Place | undefined = root;
    for (const part of path.split("/")) place = place?.inside?.get(part);
    return place;
  };
  const make = (path: string): Place => {
    let place = root;
    for (const part of path.split("/")) {
      if (place.entry === "link") throw insideALink(path);
      place.inside ??= new Map<string, Place>();
      let next = place.inside.get(part);
      if (!next) {
        if (++made > maxEntries) throw tooMany(maxEntries);
        next = { entry: null, link: "", inside: null };
        place.inside.set(part, next);
      }
      place = next;
    }
    return place;
  };
  for (const { name, kind, target } of entries) {
    entrySegments(name);
    const path = entryPath(name);
    if (path === "") {
      if (kind === "folder") continue;
      throw new BadRequestException("Refusing an archive that has something else in the place of its own folder");
    }
    const first = kind === "second name" ? find(entryPath(target)) : undefined;
    const place = make(path);
    // How GNU tar writes what it packs a second time.
    if (first === place && place.entry !== null) continue;
    const link = kind === "link" || (kind === "second name" && first?.entry !== "file") ? `${kind} ${target}` : "";
    if (link === "" ? place.entry === "link" : place.entry !== null && place.link !== link) {
      throw new BadRequestException(`Refusing an archive that has ${path} both as a link and as something else`);
    }
    if (link !== "") {
      if (place.inside) throw insideALink(`${path}/${String([...place.inside.keys()][0])}`);
      Object.assign(place, { entry: "link", link });
    } else if (place.entry !== "file") {
      place.entry = kind === "file" || kind === "second name" ? "file" : "other";
    }
  }
  return made;
}

function insideALink(path: string): BadRequestException {
  return new BadRequestException(`Refusing an archive entry inside a link: ${path}`);
}

function tooMany(maxEntries: number): PayloadTooLargeException {
  return new PayloadTooLargeException(`Archive has too many entries (max ${maxEntries})`);
}
