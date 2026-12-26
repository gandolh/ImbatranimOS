import { constants } from "fs";
import * as fs from "fs/promises";
import { join } from "path";

/** What a folder's owner needs to put files into it, find them and move them. Nobody else gets in meanwhile. */
export const OWNER_ONLY = 0o700;

/** Open a folder to its owner, and return the mode it had. Anything else at `abs`, a link too, stays as it is: null. */
export async function openFolder(abs: string): Promise<number | null> {
  const stat = await fs.lstat(abs);
  if (!stat.isDirectory()) return null;
  await fs.chmod(abs, OWNER_ONLY);
  return stat.mode & 0o7777;
}

/** Open every folder of a tree to its owner. No link is followed, and what is gone by now is passed over. */
async function openTree(abs: string): Promise<void> {
  try {
    if ((await openFolder(abs)) === null) return;
    for (const d of await fs.readdir(abs, { withFileTypes: true })) {
      if (d.isDirectory()) await openTree(join(abs, d.name));
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}

/**
 * Delete a tree that this program made, moved aside, or has in the Trash. `fs.rm` stops at a folder its owner can't write into, and says so
 * while it still deletes other parts of the tree.
 */
export async function removeUnpacked(abs: string): Promise<void> {
  await fs.rm(abs, { recursive: true, force: true }).catch(async (err: NodeJS.ErrnoException) => {
    if (err.code !== "EACCES" && err.code !== "EPERM") throw err;
    await openTree(abs);
    await fs.rm(abs, { recursive: true, force: true });
  });
}

/** Give the folder at `abs` its mode. If there is a link or nothing by now, someone changed it, and it stays that way. */
export async function giveMode(abs: string, mode: number): Promise<void> {
  const flags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
  const folder = await fs.open(abs, flags).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT" || err.code === "ENOTDIR" || err.code === "ELOOP") return null;
    throw err;
  });
  try {
    await folder?.chmod(mode);
  } finally {
    await folder?.close();
  }
}
