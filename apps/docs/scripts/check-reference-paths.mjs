// Fails when a page of the generated backend reference names a folder of the machine that built it.
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PATH_GOES_BEFORE = /[\p{L}\p{N}._~/-]$/u;
// A full stop with none of these after it ends a sentence, not a name.
const NAME_GOES_ON = /^(?:[\p{L}\p{N}_~-]|\.[\p{L}\p{N}._~/-])/u;
// The search index is JSON: a line break before a path is written as `\n` there, and that `n` is no part of the path.
const ESCAPED_BREAK = /\\[nrt]$/;
// file:///srv/site: the first two slashes are the address's, the third is the path's.
const SCHEME = /:\/\/$/;

/**
 * True when `text` names `folder` as an absolute path. A checkout in a short folder needs the ends checked:
 * `src/app.module.ts` holds "/app" and names no folder.
 */
export function namesFolder(text, folder) {
  for (let at = text.indexOf(folder); at !== -1; at = text.indexOf(folder, at + 1)) {
    const before = text.slice(Math.max(0, at - 3), at);
    const after = text.slice(at + folder.length, at + folder.length + 3);
    const starts = !PATH_GOES_BEFORE.test(before) || ESCAPED_BREAK.test(before) || SCHEME.test(before);
    if (starts && !NAME_GOES_ON.test(after)) return true;
  }
  return false;
}

function check() {
  const docs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const reference = path.join(docs, "static/reference/backend");
  const home = homedir();
  const folders = Object.entries({
    "repository's root": path.resolve(docs, "../.."),
    "home folder": home && path.resolve(home),
  }).flatMap(([name, folder]) => {
    if (folder && folder !== path.parse(folder).root) return [folder];
    console.log(`Not looking for the ${name}: it is "${folder}" here, which every path holds.`);
    return [];
  });

  const files = readdirSync(reference, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
  const found = files.filter((file) => {
    const text = readFileSync(file, "utf8");
    return folders.some((folder) => namesFolder(text, folder));
  });

  if (files.length === 0) {
    console.error("The backend reference has no files: did Compodoc run?");
    process.exitCode = 1;
  } else if (found.length > 0) {
    console.error(`${found.length} of ${files.length} reference files name a folder of this machine, among them:`);
    for (const file of found.sort().slice(0, 5)) console.error(`  ${path.relative(reference, file)}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) check();
