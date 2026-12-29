import { spawn } from "child_process";
import type { FileHandle } from "fs/promises";

import { childEnv } from "../../child-env";

/** The longest a picture may take. */
const MAX_MS = 10_000;
/** The most memory a process may map, in KiB: 256 MiB. */
const MAX_KIB = 256 * 1024;

/**
 * Writes a WebP of at most 256 px on its long side, turned upright and without the picture's metadata, and answers
 * whether that worked.
 *
 * The program gets the picture as its input and the result as its output, both open already: it never sees a path, so
 * a name can't be read as an option, and what was checked is what is read. It runs without the loaders its library
 * calls untrusted, on one thread. The shell only sets the memory limit and becomes the program.
 */
export function makeThumbnail(picture: FileHandle, thumbnail: FileHandle): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(
      "sh",
      [
        "-c",
        `ulimit -v ${MAX_KIB} && exec vipsthumbnail "$@"`,
        "vipsthumbnail",
        "stdin",
        "--size=256x256>",
        // The short names, because Debian's 8.16 doesn't know `--output-profile` and `--path`. Both work in 8.18 too.
        "-e",
        "srgb",
        "-o",
        ".webp[Q=75,keep=none]",
      ],
      {
        cwd: "/",
        // glibc keeps 64 MiB of addresses for each thread that asks for memory, which the limit counts. musl doesn't.
        env: { ...childEnv(), VIPS_BLOCK_UNTRUSTED: "1", VIPS_CONCURRENCY: "1", MALLOC_ARENA_MAX: "1" },
        stdio: [picture.fd, thumbnail.fd, "ignore"],
      },
    );
    const timer = setTimeout(() => child.kill("SIGKILL"), MAX_MS);
    const end = (made: boolean) => {
      clearTimeout(timer);
      resolve(made);
    };
    child.once("error", () => end(false));
    child.once("close", (code) => end(code === 0));
  });
}
