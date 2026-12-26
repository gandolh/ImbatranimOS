import { tmpdir } from "os";
import { dirname, join } from "path";

/**
 * Where unsaved text waits: beside the database, so on the home volume (`~/.imbatranim/drafts`) in the image and
 * in a hidden folder. The backup leaves the whole directory out.
 */
export function draftsDir(dbPath: string): string {
  if (dbPath === ":memory:") return join(tmpdir(), `imbatranim-drafts-${process.pid}`);
  return join(dirname(dbPath), "drafts");
}
