import { execFileSync } from "child_process";
import { createHash } from "crypto";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { dirname, join } from "path";
import Database from "better-sqlite3";
import {
  backUp,
  compileBackend,
  homeOf,
  inAProcess,
  type Place,
  startMachine,
} from "../../../test/fixtures/stopped-restore";

const LAST_STEP = "rm home/.imbatranim-rollback-ID/.imbatranim-undo.json";
const LOG = "home/.imbatranim/logs/system.log";
const LONG = 300_000;
/** What a start answers that had nothing to undo, and one that undid a restore. */
const QUIET = { closed: null, told: null, logged: [] };
const UNDONE = {
  closed: null,
  told: { title: "A restore was interrupted", body: "Your files are as they were before it." },
  logged: ["warn: A restore was interrupted. Your files are as they were before it."],
};

/** Each stop is a real process that ends itself right after one change on the disk; the next start is a new one. */
describe.each([
  ["the database in the folder that the backup brings", "home/.imbatranim/db.sqlite", false],
  ["the database outside the home", "data/db.sqlite", false],
  ["a read-only folder at the top of the home", "home/.imbatranim/db.sqlite", true],
])("a restore that is cut short, with %s", (_, db, withLocked) => {
  let scratch: string;
  let tarball: string;
  let program: string;
  const prevRoot = process.env.FILES_ROOT;
  const place = (name: string): Place => ({ root: join(scratch, name), db });

  const write = async (root: string, rel: string, content: string): Promise<void> => {
    await fs.mkdir(dirname(join(root, rel)), { recursive: true });
    await fs.writeFile(join(root, rel), content);
  };

  beforeAll(async () => {
    scratch = await fs.mkdtemp(join(tmpdir(), "imb-cut-short-"));
    program = compileBackend(join(scratch, "backend"));
    const { root } = place("template");
    await write(root, "home/.profile", "the profile in the backup");
    await write(root, "home/Documents/letter.txt", "dear world");
    await write(root, "home/Music/song.txt", "la la");
    await write(root, "home/shortcut/file.txt", "a folder in the backup");
    if (withLocked) await write(root, "home/Locked/sealed.txt", "sealed in the backup");
    if (withLocked) await fs.chmod(join(root, "home/Locked"), 0o555);
    await fs.mkdir(dirname(join(root, db)), { recursive: true });
    await fs.mkdir(join(root, "home/.imbatranim"), { recursive: true });

    const machine = await startMachine(place("template"));
    machine.db.db.prepare("INSERT INTO todos (text) VALUES ('in the backup')").run();
    tarball = join(scratch, "backup.tar.gz");
    await backUp(machine.service, tarball);
    machine.db.db.prepare("INSERT INTO todos (text) VALUES ('since the backup')").run();
    machine.db.onApplicationShutdown();

    await write(root, "home/.profile", "the profile since");
    await write(root, "home/Documents/letter.txt", "edited since");
    await write(root, "home/Documents/a new one.txt", "written since");
    await write(root, "home/.imbatranim/apps/clock@b1/index.html", "an app since");
    await write(root, "home/Pictures/cat.txt", "in no backup");
    if (withLocked) await fs.writeFile(join(root, "home/Locked/sealed.txt"), "sealed again since");
    await fs.rm(join(root, "home/Music"), { recursive: true });
    await fs.rm(join(root, "home/shortcut"), { recursive: true });
    await fs.symlink("nowhere/at/all", join(root, "home/shortcut"));
  }, LONG);

  afterAll(async () => {
    if (prevRoot === undefined) delete process.env.FILES_ROOT;
    else process.env.FILES_ROOT = prevRoot;
    execFileSync("chmod", ["-R", "u+rwX", scratch]);
    await fs.rm(scratch, { recursive: true, force: true });
  });

  /** Every file, folder and link under `root`, by hand: a recursive listing would go into linked folders. */
  const tree = async (root: string, dir = ""): Promise<Record<string, string>> => {
    const found: Record<string, string> = {};
    for (const entry of await fs.readdir(join(root, dir), { withFileTypes: true })) {
      const rel = join(dir, entry.name);
      const mode = ((await fs.lstat(join(root, rel))).mode & 0o777).toString(8);
      if (rel === LOG) continue;
      if (entry.isSymbolicLink()) found[rel] = `link to ${await fs.readlink(join(root, rel))}`;
      else if (entry.isDirectory()) Object.assign(found, { [rel]: `folder ${mode}` }, await tree(root, rel));
      else {
        const bytes = await fs.readFile(join(root, rel));
        found[rel] = `${bytes.length} bytes ${mode} ${createHash("sha256").update(bytes).digest("hex")}`;
      }
    }
    return found;
  };

  const start = async (at: Place) => {
    const { db: opened, logs, service } = await startMachine(at);
    const told = service.claimNotice();
    const { entries } = await logs.tail({ q: "backup.restore-undone" });
    const closed = opened.migrationFailure;
    opened.onApplicationShutdown();
    return { closed, told, logged: entries.map((entry) => `${entry.level}: ${entry.msg}`) };
  };

  const todos = (at: Place) => {
    const opened = new Database(join(at.root, db), { readonly: true });
    const rows = opened.prepare("SELECT text FROM todos").all() as { text: string }[];
    opened.close();
    return rows.map((row) => row.text);
  };

  /** A restore in a process that ends after its change number `last`. The copy is the machine from just before. */
  const cutShort = async (name: string, last: number) => {
    const at = place(name);
    const copy = place(`${name}-before`);
    execFileSync("cp", ["-a", place("template").root, at.root]);
    const upload = join(scratch, `${name}.tar.gz`);
    await fs.copyFile(tarball, upload);
    const run = await inAProcess(program, { does: "restore", place: at, last, tarball: upload, copyTo: copy.root });
    return { at, copy, ...run };
  };

  const chmodsOf = (changes: string[]) => changes.filter((c) => c.startsWith("chmod"));
  const LOCKED = withLocked ? ["chmod home/Locked"] : [];

  /** One process for each of `changes`, ended after it: two at a time. */
  const atEach = async <T>(changes: string[], cut: (last: number) => Promise<T>): Promise<T[]> => {
    const cuts: T[] = [];
    const next = changes.keys();
    const worker = async () => {
      for (const i of next) cuts[i] = await cut(i + 1);
    };
    await Promise.all([worker(), worker()]);
    return cuts;
  };

  const isWhole = async (at: Place, copy: Place): Promise<boolean> => {
    await start(copy);
    const [now, before] = [await tree(at.root), await tree(copy.root)];
    expect(now).toEqual(before);
    return true;
  };

  it(
    "is undone by the next start, wherever it stopped",
    async () => {
      const { at: finished, changes, ended } = await cutShort("finished", 0);
      expect(ended).toBe(false);
      expect((await fs.readdir(homeOf(finished))).filter((n) => n.startsWith(".imbatranim-"))).toEqual([]);
      const lastStep = changes.indexOf(LAST_STEP);
      const written = changes.findIndex((c) => c.startsWith("rename") && c.endsWith("/.imbatranim-undo.json"));
      const moves = changes.filter((c, i) => i < lastStep && c.startsWith("rename") && c.includes("rollback-ID"));
      expect(moves).toHaveLength(db.startsWith("home/") && !withLocked ? 5 : 6);
      expect(chmodsOf(changes.slice(written, lastStep))).toEqual(LOCKED);

      const stops = await atEach(changes.slice(0, lastStep + 3), (last) => cutShort(`stop-${last}`, last));
      for (const [i, { at, copy, changes: made, ended: cut }] of stops.entries()) {
        const last = i + 1;
        expect({ cut, made }).toEqual({ cut: true, made: changes.slice(0, last) });
        const answer = await start(at);
        const undoes = last > written && last <= lastStep;
        expect({ after: changes[i], ...answer }).toEqual({ after: changes[i], ...(undoes ? UNDONE : QUIET) });
        if (last <= lastStep) {
          expect(await isWhole(at, copy)).toBe(true);
          expect(todos(at)).toEqual(["in the backup", "since the backup", "written last, still in the log"]);
        } else {
          expect(todos(at)).toEqual(["in the backup"]);
          expect(await fs.readFile(join(homeOf(at), "Documents/letter.txt"), "utf8")).toBe("dear world");
        }
      }
    },
    LONG,
  );

  it(
    "is undone also when the undo itself is cut short, wherever that stopped",
    async () => {
      const whole = (await cutShort("whole", 0)).changes;
      const { at, copy } = await cutShort("most", whole.indexOf(LAST_STEP));
      const cutAgain = async (name: string, last: number) => {
        const again = place(name);
        execFileSync("cp", ["-a", at.root, again.root]);
        const plan = (await fs.readdir(homeOf(again))).find((n) => n.startsWith(".imbatranim-rollback-"))!;
        const undoFile = join(homeOf(again), plan, ".imbatranim-undo.json");
        const text = await fs.readFile(undoFile, "utf8");
        await fs.writeFile(undoFile, text.replaceAll(join(at.root, "data"), join(again.root, "data")));
        return { again, ...(await inAProcess(program, { does: "start", place: again, last })) };
      };
      const { again: undone, changes, ended } = await cutAgain("undone", 0);
      expect(ended).toBe(false);
      const renames = withLocked ? 11 : db.startsWith("home/") ? 9 : 10;
      expect(changes.filter((c) => c.startsWith("rename"))).toHaveLength(renames);
      expect(chmodsOf(changes)).toEqual(LOCKED);
      expect((await start(undone)).told).toEqual(UNDONE.told);
      expect(await isWhole(undone, copy)).toBe(true);

      const stops = await atEach(changes, (last) => cutAgain(`again-${last}`, last));
      for (const [i, { again, changes: made, ended: cut }] of stops.entries()) {
        const last = i + 1;
        expect({ cut, made }).toEqual({ cut: true, made: changes.slice(0, last) });
        const answer = await start(again);
        expect(answer.closed).toBeNull();
        expect(await isWhole(again, copy)).toBe(true);
        expect(answer.told).toEqual(UNDONE.told);
      }
    },
    LONG,
  );
});
