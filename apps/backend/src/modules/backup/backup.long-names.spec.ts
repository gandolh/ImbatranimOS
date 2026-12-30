import { existsSync } from "fs";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { homeOf, type Place, startMachine } from "../../../test/fixtures/stopped-restore";
import { type PackedEntry, tarball } from "../archive/testing";
import { BACKUP_METADATA } from "./backup.service";

const BUSYBOX = "/bin/busybox";
const PROGRAMS = ["the first tar in PATH", ...(existsSync(BUSYBOX) ? ["busybox tar"] : [])];

describe.each(PROGRAMS)("a backup with long names, with %s", (program) => {
  let place: Place;
  let machine: Awaited<ReturnType<typeof startMachine>>;
  const prevRoot = process.env.FILES_ROOT;
  const prevPath = process.env.PATH;

  beforeEach(async () => {
    place = { root: await fs.mkdtemp(join(tmpdir(), "imb-long-names-")), db: "home/.imbatranim/db.sqlite" };
    await fs.mkdir(join(homeOf(place), ".imbatranim"), { recursive: true });
    if (program === "busybox tar") {
      await fs.mkdir(join(place.root, "bin"));
      await fs.symlink(BUSYBOX, join(place.root, "bin", "tar"));
      process.env.PATH = `${join(place.root, "bin")}:${prevPath}`;
    }
    machine = await startMachine(place);
  });

  afterEach(async () => {
    machine.db.onApplicationShutdown();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    process.env.PATH = prevPath;
    await fs.rm(place.root, { recursive: true, force: true });
  });

  it("gets a preview when its list is longer than 32 MB", async () => {
    const file = (name: string, text = ""): PackedEntry => ({ name, type: "file", content: Buffer.from(text) });
    const manifest = { product: "ImbatranimOS", manifestVersion: 1, createdAt: "2026-12-26T00:00:00.000Z" };
    const long = Array.from({ length: 8500 }, (_, i) => file(`Notes/${i}${"n".repeat(4000)}`));
    const path = join(place.root, "backup.tar.gz");
    const own = [
      file(BACKUP_METADATA.manifest, JSON.stringify(manifest)),
      file(BACKUP_METADATA.database, "a database"),
    ];
    await fs.writeFile(path, tarball([...own, ...long]));

    const preview = await machine.service.inspect(path);

    expect(preview.fileCount).toBe(8502);
    expect(preview.entries.map((entry) => entry.name)).toEqual([".imbatranim", "Notes"]);
  }, 60_000);
});
