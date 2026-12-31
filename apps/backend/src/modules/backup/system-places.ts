import { readlink } from "fs/promises";
import { isAbsolute, join, resolve, sep } from "path";
import { browserProfileKeyPath } from "../browser/browser-profile.service";
import { draftsDir } from "../drafts/drafts.paths";
import { marketplaceAppsDir } from "../marketplace/marketplace.service";
import { SYSTEM_FOLDER } from "./restore-plan";

/** SQLite's files beside a database. */
export const SIDECAR_SUFFIXES = ["-wal", "-shm", "-journal"];

/** What Linux follows on the way to one file before it gives up. */
const MAX_LINKS = 40;

/** What the server keeps beside its database: the Browser's key, the installed apps' builds, which it runs, and the drafts. */
export function besideDatabase(dbPath: string): string[] {
  return [browserProfileKeyPath(dbPath), marketplaceAppsDir(dbPath), draftsDir(dbPath)];
}

/** Every link on the way to `path`, and where they lead in the end. What takes the place of a link changes the way too. */
async function wayTo(path: string): Promise<string[]> {
  const links: string[] = [];
  const left = path.split(sep);
  let at: string = sep;
  for (let name = left.shift(); name !== undefined; name = left.shift()) {
    const next = join(at, name);
    const target = links.length < MAX_LINKS ? await readlink(next).catch(() => null) : null;
    if (target === null) {
      at = next;
      continue;
    }
    links.push(next);
    left.unshift(...target.split(sep));
    if (isAbsolute(target)) at = sep;
  }
  return [...links, at];
}

/**
 * Tells of a path whether only the server may put something there: its own folder in the home, with all in it, and what
 * it keeps at `dbPath` and beside it, wherever that is. Who the machine belongs to, who is signed in, what each app may do
 * and which programs the server runs come from there. The path is a real one: only its last name may be a link.
 */
export async function systemsOwn(home: string, dbPath: string | undefined): Promise<(path: string) => boolean> {
  const own = [join(home, SYSTEM_FOLDER)];
  if (dbPath !== undefined) {
    own.push(...["", ...SIDECAR_SUFFIXES].map((suffix) => dbPath + suffix), ...besideDatabase(dbPath));
  }
  const places = [...new Set((await Promise.all(own.map((path) => wayTo(resolve(path))))).flat())];
  return (path) => places.some((place) => path === place || path.startsWith(place + sep));
}
