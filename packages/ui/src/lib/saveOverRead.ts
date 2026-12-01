import { FileConflictError } from "./files";
import type { SystemFs } from "../system";
import type { FileConflictChoice } from "../hooks/useFileConflict";

export type SaveOverReadOutcome =
  { outcome: "saved"; version: string | null } | { outcome: "reload" } | { outcome: "cancel" };

export async function saveOverRead(
  fs: Pick<SystemFs, "upload">,
  target: { root: string; path: string; name: string },
  bytes: ArrayBuffer | Uint8Array,
  expected: string | null | undefined,
  ask: (name: string) => Promise<FileConflictChoice>,
): Promise<SaveOverReadOutcome> {
  const { root, path, name } = target;
  try {
    const written = await fs.upload(root, path, bytes, name, { expected: expected ?? undefined });
    return { outcome: "saved", version: written.version };
  } catch (err) {
    if (!(err instanceof FileConflictError)) throw err;
    const choice = await ask(name);
    if (choice !== "overwrite") return { outcome: choice };
    const written = await fs.upload(root, path, bytes, name);
    return { outcome: "saved", version: written.version };
  }
}
