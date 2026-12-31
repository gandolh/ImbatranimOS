import { execFileSync, spawn } from "child_process";
import nodeFs, { promises, writeSync } from "fs";
import { delimiter, dirname, join, relative } from "path";
import type { ConfigService } from "@nestjs/config";
import * as ts from "typescript";
import { DbService } from "../../src/db/db.service";
import { AppDataService } from "../../src/modules/app-data/app-data.service";
import { DataMovesService } from "../../src/modules/app-data/data-moves.service";
import type { InstalledApps } from "../../src/modules/app-identity/installed-apps";
import { ModeStore } from "../../src/modules/app-identity/mode-store.service";
import { ArchiveService } from "../../src/modules/archive/archive.service";
import { BackupService } from "../../src/modules/backup/backup.service";
import { FilesService } from "../../src/modules/files/files.service";
import { RecentService } from "../../src/modules/files/recent.service";
import { TrashService } from "../../src/modules/files/trash.service";
import { makeLocalIdentity } from "../../src/modules/identity/testing";
import { LogService } from "../../src/modules/logs/log.service";

/** A machine on a throwaway folder: its home, and the database where the test wants it. */
export interface Place {
  root: string;
  db: string;
}

export const homeOf = (place: Place) => join(place.root, "home");

/** The real data moves, which empty the tables of Todo and Bookmarks. */
function dataMoves(db: DbService, files: FilesService, logs: LogService): DataMovesService {
  const installed = { isGone: () => true } as unknown as InstalledApps;
  return new DataMovesService(db, new AppDataService(new ModeStore(db), installed), files, new RecentService(db), logs);
}

/**
 * The backend's services for a restore, started as Nest starts them, with a relative `DB_PATH` as by default. The data
 * moves run only `withMoves`.
 */
export async function startMachine(place: Place, { withMoves = false } = {}) {
  process.env.FILES_ROOT = homeOf(place);
  const config = {
    get: (key: string) => (key === "DB_PATH" ? relative(process.cwd(), join(place.root, place.db)) : 24),
  } as unknown as ConfigService<never, true>;
  const db = new DbService(config);
  db.onModuleInit();
  const files = new FilesService();
  const logs = new LogService();
  await logs.onModuleInit();
  const none = { run: () => Promise.resolve(), onApplicationBootstrap: () => Promise.resolve() };
  const moves = withMoves ? dataMoves(db, files, logs) : (none as unknown as DataMovesService);
  const service = new BackupService(
    files,
    new ArchiveService(files, db),
    db,
    logs,
    makeLocalIdentity(db),
    moves,
    new TrashService(files, undefined, db),
  );
  await service.onModuleInit();
  await moves.onApplicationBootstrap();
  await service.onApplicationBootstrap();
  await logs.flush();
  return { db, logs, service };
}

/** Take a backup into `to`. It is read from the first moment on: Node drops what nobody read when `tar` ends. */
export async function backUp(service: BackupService, to: string): Promise<void> {
  const backup = await service.openBackupStream();
  const chunks: Buffer[] = [];
  backup.stream.on("data", (chunk: Buffer) => chunks.push(chunk));
  await backup.done;
  await backup.dispose();
  await promises.writeFile(to, Buffer.concat(chunks));
}

const CHANGES = ["rename", "rm", "rmdir", "mkdir", "chmod"] as const;

/** What can make a file. It counts as a change when the file wasn't there. */
const MAKERS = ["open", "writeFile", "appendFile"] as const;

/**
 * From here on every change on the disk is printed, and the process ends right after the one with number `last`.
 * A file made by `tar` or by SQLite isn't seen.
 */
function endAfter(root: string, last: number): void {
  let count = 0;
  const changed = (name: string, paths: unknown[]) => {
    const where = paths.filter((p) => typeof p === "string").map((p) => relative(root, p));
    if (where.some((p) => p.startsWith(".."))) return;
    writeSync(1, `${[name, ...where].join(" ").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "ID")}\n`);
    if (++count === last) process.kill(process.pid, "SIGKILL");
  };
  const isThere = (path: unknown) =>
    typeof path !== "string" || nodeFs.lstatSync(path, { throwIfNoEntry: false }) !== undefined;
  for (const name of MAKERS) {
    const later = promises[name] as (...args: unknown[]) => Promise<unknown>;
    Object.assign(promises, {
      [name]: async (...args: unknown[]) => {
        const wasThere = isThere(args[0]);
        const answer = await later(...args);
        if (!wasThere && isThere(args[0])) changed("create", [args[0]]);
        return answer;
      },
    });
    const now = nodeFs[`${name}Sync`] as (...args: unknown[]) => unknown;
    Object.assign(nodeFs, {
      [`${name}Sync`]: (...args: unknown[]) => {
        const wasThere = isThere(args[0]);
        const answer = now(...args);
        if (!wasThere && isThere(args[0])) changed("create", [args[0]]);
        return answer;
      },
    });
  }
  for (const name of CHANGES) {
    const later = promises[name] as (...args: unknown[]) => Promise<unknown>;
    Object.assign(promises, {
      [name]: async (...args: unknown[]) => {
        const answer = await later(...args);
        changed(name, args);
        return answer;
      },
    });
    const now = nodeFs[`${name}Sync`] as (...args: unknown[]) => unknown;
    Object.assign(nodeFs, {
      [`${name}Sync`]: (...args: unknown[]) => {
        const answer = now(...args);
        changed(name, args);
        return answer;
      },
    });
  }
  // A folder gets its mode through a handle too, so that no link is followed.
  const { open } = promises;
  Object.assign(promises, {
    open: async (...args: Parameters<typeof open>) => {
      const handle = await open(...args);
      const itsOwn = Object.getPrototypeOf(handle) as typeof handle;
      handle.chmod = async (mode) => {
        await itsOwn.chmod.call(handle, mode);
        changed("chmod", [args[0]]);
      };
      return handle;
    },
  });
}

type Work = { place: Place; last: number } & ({ does: "start" } | { does: "restore"; tarball: string; copyTo: string });

const BACKEND = join(__dirname, "../..");

/** The backend as plain JavaScript in `into`, once, so that no process has to compile it again. */
export function compileBackend(into: string): string {
  const compilerOptions: ts.CompilerOptions = {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2023,
    esModuleInterop: true,
    experimentalDecorators: true,
    emitDecoratorMetadata: true,
  };
  const sources = nodeFs.readdirSync(join(BACKEND, "src"), { recursive: true, encoding: "utf8" });
  const files = sources.filter((name) => name.endsWith(".ts") && !name.endsWith(".spec.ts"));
  for (const file of [...files.map((name) => join("src", name)), relative(BACKEND, __filename)]) {
    const text = nodeFs.readFileSync(join(BACKEND, file), "utf8");
    const out = join(into, file.replace(/\.ts$/, ".js"));
    nodeFs.mkdirSync(dirname(out), { recursive: true });
    nodeFs.writeFileSync(out, ts.transpileModule(text, { compilerOptions }).outputText);
  }
  return join(into, relative(BACKEND, __filename).replace(/\.ts$/, ".js"));
}

/**
 * What a process of `program` changed on the disk until it ended, one line each, and whether it was ended. It fails when
 * the process isn't done after `limit` milliseconds.
 */
export async function inAProcess(
  program: string,
  work: Work,
  limit?: number,
): Promise<{ changes: string[]; ended: boolean }> {
  const modules = [join(BACKEND, "node_modules"), join(BACKEND, "../../node_modules")];
  const child = spawn(process.execPath, [program, JSON.stringify(work)], {
    env: { ...process.env, NODE_PATH: modules.join(delimiter) },
    stdio: ["ignore", "pipe", "pipe"],
    timeout: limit,
  });
  let out = "";
  let err = "";
  child.stdout.on("data", (chunk: Buffer) => (out += chunk.toString()));
  child.stderr.on("data", (chunk: Buffer) => (err += chunk.toString()));
  const [code, signal] = await new Promise<[number | null, string | null]>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (...how) => resolve(how));
  });
  if (code !== 0 && signal !== "SIGKILL") throw new Error(`the process failed, or took too long: ${err.slice(-2000)}`);
  return {
    changes: out.split("\n").filter((line) => /^(create|rename|rm|rmdir|mkdir|chmod) /.test(line)),
    ended: signal !== null,
  };
}

async function main(work: Work): Promise<void> {
  if (work.does === "start") {
    endAfter(work.place.root, work.last);
    await startMachine(work.place);
    return;
  }
  const { db, service } = await startMachine(work.place);
  db.db.prepare("INSERT INTO todos (text) VALUES ('written last, still in the log')").run();
  const { id } = await service.inspect(work.tarball);
  execFileSync("cp", ["-a", work.place.root, work.copyTo]);
  endAfter(work.place.root, work.last);
  await service.apply(id);
}

if (require.main === module) void main(JSON.parse(process.argv[2]) as Work);
