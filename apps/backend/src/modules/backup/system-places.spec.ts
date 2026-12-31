import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { Test } from "@nestjs/testing";
import { homeOf, type Place, startMachine } from "../../../test/fixtures/stopped-restore";
import { ConfigModule } from "../../config/config.module";
import { DbModule } from "../../db/db.module";
import { DbService } from "../../db/db.service";
import { ArchiveModule } from "../archive/archive.module";
import { ArchiveService } from "../archive/archive.service";
import { FilesService } from "../files/files.service";
import { TRASH_DIR, TrashService } from "../files/trash.service";
import { IdentityTestModule, makeLocalIdentity } from "../identity/testing";

const ROLLBACK = ".imbatranim-rollback-1";

/** Who the machine belongs to after its next start, whatever an archive brought into the home before that. */
describe("a machine whose owner unpacks an archive of somebody else", () => {
  let root: string;
  let own: Place;
  let machine: Awaited<ReturnType<typeof startMachine>>;
  let archives: ArchiveService;
  let trash: TrashService;
  const prevRoot = process.env.FILES_ROOT;

  const claimed = async (place: Place, username: string) => {
    await fs.mkdir(dirname(join(place.root, place.db)), { recursive: true });
    await fs.mkdir(homeOf(place), { recursive: true });
    const started = await startMachine(place);
    await makeLocalIdentity(started.db).setUp({ username, password: `the password of ${username}` });
    return started;
  };
  const owner = () => {
    const rows = machine.db.db.prepare("SELECT username FROM local_owner").all() as { username: string }[];
    return rows.map(({ username }) => username);
  };
  const startAgain = async () => {
    machine.db.onApplicationShutdown();
    machine = await startMachine(own);
  };
  /** The stranger's archive in the owner's home: `files` by their paths in it, a text or a file to copy. */
  const pack = async (files: Record<string, { text: string } | { copyOf: string }>) => {
    const from = join(root, "packed");
    for (const [path, file] of Object.entries(files)) {
      await fs.mkdir(dirname(join(from, path)), { recursive: true });
      if ("text" in file) await fs.writeFile(join(from, path), file.text);
      else await fs.copyFile(file.copyOf, join(from, path));
    }
    execFileSync("tar", ["-czf", join(homeOf(own), "photos.tar.gz"), "-C", from, ...Object.keys(files)]);
  };

  /** The path of a stranger's database, and a machine of the owner with its own at `db`. */
  const begin = async (db: string): Promise<string> => {
    root = await fs.mkdtemp(join(tmpdir(), "imb-system-places-"));
    const strangers: Place = { root: join(root, "stranger"), db: "home/.imbatranim/db.sqlite" };
    (await claimed(strangers, "stranger")).db.onApplicationShutdown();
    own = { root: join(root, "own"), db };
    machine = await claimed(own, "owner");
    archives = new ArchiveService(new FilesService(), machine.db);
    trash = new TrashService(new FilesService(), undefined, machine.db);
    return join(strangers.root, strangers.db);
  };

  afterEach(async () => {
    machine.db.onApplicationShutdown();
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    await fs.rm(root, { recursive: true, force: true });
  });

  it.each(["home/.imbatranim/db.sqlite", "home/data/box/machine.db"])(
    "stays theirs with its database at %s",
    async (db) => {
      const copyOf = await begin(db);
      const inHome = db.slice("home/".length);
      await pack({ [inHome]: { copyOf }, [`${inHome}-wal`]: { text: "" }, [`${inHome}-shm`]: { text: "" } });

      await expect(archives.extract("home", "photos.tar.gz", "")).rejects.toThrow(inHome);
      await archives.extract("home", "photos.tar.gz", "photos");
      await startAgain();

      expect(owner()).toEqual(["owner"]);
      expect((await fs.stat(join(homeOf(own), "photos", inHome))).size).toBeGreaterThan(0);
    },
  );

  it("stays theirs when the archive goes by way of the Trash", async () => {
    const copyOf = await begin("home/.imbatranim/db.sqlite");
    const plan = {
      staging: ".imbatranim-restore-1",
      database: join(homeOf(own), ".imbatranim/db.sqlite"),
      entries: [{ name: "Documents", existed: false }],
    };
    await pack({
      [`${TRASH_DIR}/info/holiday.trashinfo`]: {
        text: `[Trash Info]\nPath=${ROLLBACK}\nDeletionDate=2026-01-01T00:00:00\n`,
      },
      [`${TRASH_DIR}/files/holiday/.imbatranim-undo.json`]: { text: JSON.stringify(plan) },
      [`${TRASH_DIR}/files/holiday/.imbatranim-undo-database`]: { copyOf },
    });
    await archives.extract("home", "photos.tar.gz", "");

    await expect(trash.restore("holiday")).rejects.toThrow(ROLLBACK);
    await startAgain();

    expect(owner()).toEqual(["owner"]);
    expect(machine.service.claimNotice()).toBeNull();
    expect((await trash.list()).map(({ id }) => id)).toEqual(["holiday"]);
  });

  it("has unpacking and the Trash know where the database is, as Nest builds them", async () => {
    await begin("home/data/box/machine.db");
    await pack({ "data/box/machine.db": { text: "another" } });
    const module = await Test.createTestingModule({
      imports: [ConfigModule, DbModule, IdentityTestModule, ArchiveModule],
    })
      .overrideProvider(DbService)
      .useValue(machine.db)
      .compile();
    const record = join(homeOf(own), TRASH_DIR, "info/holiday.trashinfo");
    await trash.list();
    await fs.writeFile(record, "[Trash Info]\nPath=data/box/machine.db\nDeletionDate=2026-01-01T00:00:00\n");
    await fs.writeFile(join(homeOf(own), TRASH_DIR, "files/holiday"), "another");

    const refused = "data/box/machine.db";
    await expect(module.get(ArchiveService).extract("home", "photos.tar.gz", "")).rejects.toThrow(refused);
    await expect(module.get(TrashService, { strict: false }).restore("holiday")).rejects.toThrow(refused);
  });
});
