import { execFile } from "child_process";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { delimiter, join, resolve } from "path";
import { promisify } from "util";
import { compileBackend, homeOf, type Place } from "../../../test/fixtures/stopped-restore";
import { type PackedEntry, tarball } from "../archive/testing";
import { BACKUP_METADATA } from "./backup.service";

const BACKEND = resolve(__dirname, "../../..");
const MODULES = [join(BACKEND, "node_modules"), join(BACKEND, "../../node_modules")];

const PREVIEW = `
  const { startMachine } = require(process.argv[1]);
  void startMachine(JSON.parse(process.argv[2])).then(async ({ db, service }) => {
    const { fileCount, entries } = await service.inspect(process.argv[3]);
    db.onApplicationShutdown();
    console.log(JSON.stringify({ fileCount, entries: entries.map((entry) => entry.name) }));
  });
`;

describe("the preview of a backup with very long names", () => {
  let place: Place;

  beforeEach(async () => {
    place = { root: await fs.mkdtemp(join(tmpdir(), "imb-listing-memory-")), db: "home/.imbatranim/db.sqlite" };
    await fs.mkdir(join(homeOf(place), ".imbatranim"), { recursive: true });
  });

  afterEach(() => fs.rm(place.root, { recursive: true, force: true }));

  // The names take 80 MB, because a letter outside Latin-1 makes each letter of a name two bytes. The server without them
  // takes 45, and what finds a second entry in the place of the first has a copy. A third one doesn't fit.
  it("is read without the long listing in memory", async () => {
    const manifest = { product: "ImbatranimOS", manifestVersion: 1, createdAt: "2026-12-26T00:00:00.000Z" };
    const file = (name: string, text: string): PackedEntry => ({ name, type: "file", content: Buffer.from(text) });
    const own = [
      file(BACKUP_METADATA.manifest, JSON.stringify(manifest)),
      file(BACKUP_METADATA.database, "a database"),
    ];
    const backup = join(place.root, "backup.tar.gz");
    await fs.writeFile(backup, tarball(own));

    const names = Array.from({ length: 40_000 }, (_, i) => `./Notes/${i}🌻${"n".repeat(1000)}`);
    const files = own.map(({ name }) => `-rw-r--r-- 0/0 9 2026-01-01 00:00:00 ${name}\n`);
    const links = names.map((name) => `lrwxrwxrwx 0/0 0 2026-01-01 00:00:00 ${name} -> a place far away\n`);
    await fs.writeFile(join(place.root, "short"), [...own.map(({ name }) => name), ...names, ""].join("\n"));
    await fs.writeFile(join(place.root, "long"), [...files, ...links].join(""));
    const list = (which: string) => `exec cat "${join(place.root, which)}"`;
    const real = `PATH="${process.env.PATH}" exec tar "$@"`;
    const script = `#!/bin/sh\ncase "$1" in -tz*) ${list("short")};; -tvz*) ${list("long")};; *) ${real};; esac\n`;
    await fs.mkdir(join(place.root, "bin"));
    await fs.writeFile(join(place.root, "bin/tar"), script, { mode: 0o755 });

    const program = compileBackend(join(place.root, "js"));
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ["--max-old-space-size=225", "-e", PREVIEW, program, JSON.stringify(place), backup],
      {
        env: {
          ...process.env,
          NODE_PATH: MODULES.join(delimiter),
          PATH: `${join(place.root, "bin")}:${process.env.PATH}`,
        },
      },
    );

    expect(JSON.parse(stdout)).toEqual({ fileCount: 40_002, entries: [".imbatranim", "Notes"] });
  }, 60_000);
});
