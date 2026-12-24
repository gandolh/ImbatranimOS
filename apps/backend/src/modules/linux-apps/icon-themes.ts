import { constants, promises as fs } from "fs";
import type { FileHandle } from "fs/promises";
import { join } from "path";
import { groups } from "./desktop-entry";

/** Where the lookup finds themes, and the store their files may be in. */
export interface IconPlaces {
  /** The user's Nix profile, whose themes are in `share/icons`. */
  profile: string;
  store: string;
  /** The user's home, whose themes are in `.local/share/icons`. */
  home: string;
}

export interface IconTheme {
  /** The theme's folder, which a lookup takes. */
  id: string;
  /** What `index.theme` calls it. */
  name: string;
}

/** The sizes a lookup can ask for, in pixels. */
export const ICON_SIZES = [16, 24, 32, 48, 128] as const;
export type IconSize = (typeof ICON_SIZES)[number];

/**
 * What the icon stands for. A `file` is looked for among the theme's file
 * types and places first: `application-pdf` is a document there, and also the
 * icon of an app that opens one.
 */
export const ICON_KINDS = ["app", "file"] as const;
export type IconKind = (typeof ICON_KINDS)[number];

interface Subfolder {
  path: string;
  /** The smallest and the largest icon it is for, in pixels. */
  min: number;
  max: number;
  scale: number;
  /** Its `Context` is file types or places. */
  ofFiles: boolean;
}

interface ThemeIndex {
  name: string;
  hidden: boolean;
  parents: string[];
  folders: Subfolder[];
  /** `folders` in the order a lookup tries them, by the size it asks for. */
  bySize: Map<IconSize, Subfolder[]>;
}

interface Where {
  /** The folders that hold themes, the user's own first. */
  bases: string[];
  /** The folders a theme's file may really be in. */
  roots: string[];
}

/** A theme, from every place that has a folder of its name. */
interface Theme {
  places: string[];
  index: ThemeIndex;
}

/**
 * The size of a lookup that names none. The desktop draws an app icon at 40
 * and a screen can have three device pixels for each, so a theme of PNGs
 * answers with one that stays sharp.
 */
const DEFAULT_SIZE: IconSize = 128;

/** The folders a lookup goes through with every name before it takes the next ones. */
const ROUNDS: Record<IconKind, readonly { name: string; has: (folder: Subfolder) => boolean }[]> = {
  app: [{ name: "all", has: () => true }],
  file: [
    { name: "files", has: (folder) => folder.ofFiles },
    { name: "others", has: (folder) => !folder.ofFiles },
  ],
};

const MAX_INDEX_BYTES = 512 * 1024;
const MAX_PARENT_LEVELS = 8;
/** Themes one lookup tries, whatever their `Inherits` lists say. */
const MAX_CHAIN = 16;
/** Subfolders read from one `index.theme`. The longest list seen, hicolor's own, has 649. */
const MAX_FOLDERS = 1000;
const MAX_LISTED = 200;
const MAX_NAME_CHARS = 100;
const KEPT_INDEXES = 64;
const KEPT_ICONS = 2000;
/** The specification's rule for a folder that can change: look again after five seconds. */
const RECHECK_MS = 5000;

/** The theme every app installs its own icon into; the lookup never reads it. */
const HICOLOR = "hicolor";

/** A name an icon, a theme or a parent may have. It is joined to a path, so it is one plain file name. */
function isPlainName(name: unknown): name is string {
  return typeof name === "string" && /^[A-Za-z0-9._+-]+$/.test(name) && name !== "." && name !== "..";
}

/** A subfolder as `Directories` lists it (`48x48/apps`, `16@2x/places`): down from the theme, never up. */
function isSubfolder(path: string): boolean {
  return !path.includes("\0") && path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

function isInside(real: string, roots: readonly string[]): boolean {
  return roots.some((root) => real.startsWith(root + "/"));
}

/** The real path of a file under one of `roots`, every link followed, or null. */
async function fileInside(path: string, roots: readonly string[]): Promise<string | null> {
  // First, because most of the paths a lookup tries don't exist, and this says so in one call.
  const stat = await fs.stat(path).catch(() => null);
  if (!stat?.isFile()) return null;
  const real = await fs.realpath(path).catch(() => null);
  return real && isInside(real, roots) ? real : null;
}

/**
 * Opens a file under one of `roots`. A link can change between the check of a
 * path and its opening, so the path is checked again on the open file, which
 * no later change can swap. Non-blocking, so a pipe put in a file's place
 * can't hold a thread.
 */
async function openInside(path: string, roots: readonly string[]): Promise<FileHandle | null> {
  const real = await fileInside(path, roots);
  if (!real) return null;
  const file = await fs
    .open(real, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    .catch((err: NodeJS.ErrnoException) => {
      // Not an answer about the file: it must not be kept as one.
      if (err.code === "EMFILE" || err.code === "ENFILE") throw err;
      return null;
    });
  if (!file) return null;
  const opened = await fs.readlink(`/proc/self/fd/${file.fd}`).catch(() => "");
  const stat = await file.stat().catch(() => null);
  if (isInside(opened, roots) && stat?.isFile()) return file;
  await file.close();
  return null;
}

function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function pixels(value: string | undefined, otherwise: number): number {
  const n = value ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : otherwise;
}

/**
 * What the index says of a subfolder, or null when it doesn't describe it. The
 * range of a `Threshold` folder is its size give or take the threshold; the
 * specification's pseudocode measures from `MinSize` and `MaxSize` there,
 * which GTK and Qt don't.
 */
function subfolder(path: string, keys: Map<string, string> | undefined): Subfolder | null {
  const size = pixels(keys?.get("Size"), 0);
  if (!keys || size === 0) return null;
  let min = size;
  let max = size;
  const type = keys.get("Type") ?? "Threshold";
  if (type === "Scalable") {
    min = pixels(keys.get("MinSize"), size);
    max = pixels(keys.get("MaxSize"), size);
  } else if (type === "Threshold") {
    const threshold = pixels(keys.get("Threshold"), 2);
    min = size - threshold;
    max = size + threshold;
  }
  const context = keys.get("Context");
  return {
    path,
    min,
    max,
    scale: pixels(keys.get("Scale"), 1),
    ofFiles: context === "MimeTypes" || context === "Places",
  };
}

/** A theme's subfolders for one size: the exact ones as the theme lists them, then the closest first. */
function foldersFor({ folders, bySize }: ThemeIndex, size: IconSize): Subfolder[] {
  const kept = bySize.get(size);
  if (kept) return kept;
  const sized = folders.map((folder) => {
    const distance = Math.max(folder.min * folder.scale - size, size - folder.max * folder.scale, 0);
    return { folder, distance, exact: folder.scale === 1 && distance === 0 };
  });
  sized.sort((a, b) => Number(b.exact) - Number(a.exact) || a.distance - b.distance);
  const ordered = sized.map((s) => s.folder);
  bySize.set(size, ordered);
  return ordered;
}

function parseIndex(text: string): ThemeIndex | null {
  const all = groups(text);
  const theme = all.get("Icon Theme")?.plain;
  if (!theme) return null;
  const listed = new Set([...list(theme.get("Directories")), ...list(theme.get("ScaledDirectories"))]);
  return {
    name: (theme.get("Name") ?? "").slice(0, MAX_NAME_CHARS),
    hidden: theme.get("Hidden") === "true",
    parents: list(theme.get("Inherits")).filter(isPlainName),
    folders: [...listed]
      .filter(isSubfolder)
      .slice(0, MAX_FOLDERS)
      .flatMap((path) => subfolder(path, all.get(path)?.plain) ?? []),
    bySize: new Map(),
  };
}

async function readIndex(place: string, roots: string[]): Promise<ThemeIndex | null> {
  const file = await openInside(join(place, "index.theme"), roots);
  if (!file) return null;
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(MAX_INDEX_BYTES + 1), 0, MAX_INDEX_BYTES + 1, 0);
    return bytesRead > MAX_INDEX_BYTES ? null : parseIndex(buffer.toString("utf8", 0, bytesRead));
  } finally {
    await file.close();
  }
}

/** The last answers by key, the oldest dropped first. A failed one isn't kept. */
class Kept<T> {
  private readonly answers = new Map<string, { answer: Promise<T>; until: number }>();

  constructor(private readonly max: number) {}

  get(key: string, forMs: number, find: () => Promise<T>): Promise<T> {
    const kept = this.answers.get(key);
    if (kept && performance.now() < kept.until) return kept.answer;
    const answer = find();
    this.answers.delete(key);
    this.answers.set(key, { answer, until: performance.now() + forMs });
    answer.catch(() => this.answers.delete(key));
    const oldest = this.answers.keys().next();
    if (this.answers.size > this.max && !oldest.done) this.answers.delete(oldest.value);
    return answer;
  }
}

/**
 * Icons by name from a freedesktop icon theme, as the Icon Theme
 * Specification looks them up: the theme, then its parents depth first, and
 * in each the exact size before the closest.
 *
 * A theme comes from the internet, so its names, its links and its
 * `index.theme` are not trusted: every file is under the Nix store or
 * `~/.local/share/icons` once its links are followed, and what one lookup
 * reads is bounded. `hicolor` is never read, whoever names it: apps install
 * their own icons there, and one could stand in for the desktop's.
 */
export class IconThemes {
  private readonly indexes = new Kept<ThemeIndex | null>(KEPT_INDEXES);
  private readonly icons = new Kept<string | null>(KEPT_ICONS);

  /** `places` is asked on each call; null when this machine has no Linux apps. */
  constructor(private readonly places: () => IconPlaces | null) {}

  /** The installed themes, without the ones that ask to be hidden. */
  async list(): Promise<IconTheme[]> {
    const where = await this.where();
    const names = new Set<string>();
    for (const base of where.bases) {
      for (const name of await fs.readdir(base).catch(() => [])) if (isPlainName(name)) names.add(name);
    }
    const out: IconTheme[] = [];
    for (const id of [...names].sort().slice(0, MAX_LISTED)) {
      const index = (await this.theme(id, where))?.index;
      // A cursor theme has an index.theme too, with no folder of icons.
      if (!index || index.hidden || index.folders.length === 0) continue;
      out.push({ id, name: index.name || id });
    }
    return out;
  }

  /**
   * The real path of the first icon of `names` that `theme` has, or else its
   * parents: a theme is tried with every name before its parent is. Null when
   * none has one. `size` is the one it will be drawn at; a theme can have a
   * simpler drawing for a small one.
   */
  async find(
    theme: unknown,
    names: readonly string[],
    size: IconSize = DEFAULT_SIZE,
    kind: IconKind = "app",
  ): Promise<string | null> {
    const where = await this.where();
    for await (const found of this.chain(theme, where)) {
      for (const round of ROUNDS[kind]) {
        for (const name of names) {
          if (!isPlainName(name)) continue;
          const key = [...found.places, name, size, round.name].join("\0");
          const icon = await this.icons.get(key, this.keepFor(found.places, where), () =>
            this.search(found.places, foldersFor(found.index, size).filter(round.has), name, where.roots),
          );
          if (icon) return icon;
        }
      }
    }
    return null;
  }

  /** Opens an icon file if it is where one may be. The caller closes it. */
  async open(path: string): Promise<FileHandle | null> {
    return openInside(path, (await this.where()).roots);
  }

  private async where(): Promise<Where> {
    const at = this.places();
    if (!at) return { bases: [], roots: [] };
    const store = await fs.realpath(at.store).catch(() => at.store);
    const home = await fs.realpath(at.home).catch(() => at.home);
    // Not followed itself: a link in its place would open wherever it points.
    const own = join(home, ".local", "share", "icons");
    return { bases: [own, join(at.profile, "share", "icons")], roots: [store, "/nix/store", own] };
  }

  /** An answer about the store never changes; one about the user's own folder can. */
  private keepFor(places: readonly string[], where: Where): number {
    return places.some((place) => isInside(place, where.bases.slice(0, 1))) ? RECHECK_MS : Infinity;
  }

  private async theme(name: unknown, where: Where): Promise<Theme | null> {
    if (!isPlainName(name) || name === HICOLOR) return null;
    const places: string[] = [];
    for (const base of where.bases) {
      const real = await fs.realpath(join(base, name)).catch(() => null);
      if (real && isInside(real, where.roots)) places.push(real);
    }
    for (const place of places) {
      const index = await this.indexes.get(place, this.keepFor([place], where), () => readIndex(place, where.roots));
      if (index) return { places, index };
    }
    return null;
  }

  /** The theme and its parents, depth first, each once. One that isn't there is skipped. */
  private async *chain(name: unknown, where: Where, level = 0, seen = new Set<unknown>()): AsyncGenerator<Theme> {
    if (level > MAX_PARENT_LEVELS || seen.has(name) || seen.size >= MAX_CHAIN) return;
    seen.add(name);
    const theme = await this.theme(name, where);
    if (!theme) return;
    yield theme;
    for (const parent of theme.index.parents) yield* this.chain(parent, where, level + 1, seen);
  }

  private async search(
    places: readonly string[],
    folders: readonly Subfolder[],
    name: string,
    roots: string[],
  ): Promise<string | null> {
    for (const folder of folders) {
      for (const place of places) {
        for (const ext of [".png", ".svg"]) {
          const real = await fileInside(join(place, folder.path, name + ext), roots);
          if (real && /\.(png|svg)$/.test(real)) return real;
        }
      }
    }
    return null;
  }
}
