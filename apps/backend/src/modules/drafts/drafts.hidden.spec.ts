import type { ConfigService } from "@nestjs/config";
import { execFileSync } from "child_process";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

import { DbService } from "../../db/db.service";
import type { DataMovesService } from "../app-data/data-moves.service";
import { ArchiveService } from "../archive/archive.service";
import { BackupService } from "../backup/backup.service";
import type { DesktopLayouts } from "../desktop-sessions/desktop-layouts.service";
import { FilesService } from "../files/files.service";
import { TrashService } from "../files/trash.service";
import { makeLocalIdentity } from "../identity/testing";
import { LogService } from "../logs/log.service";
import { DraftsService } from "./drafts.service";

/** Drafts are in the home folder's volume, so a backup and Files have to pass them by. */
describe("where drafts are kept", () => {
  const prevRoot = process.env.FILES_ROOT;
  let home: string;
  let db: DbService;

  beforeEach(async () => {
    home = await fs.mkdtemp(join(tmpdir(), "imb-drafts-home-"));
    process.env.FILES_ROOT = home;
    await fs.mkdir(join(home, ".imbatranim"));
    await fs.writeFile(join(home, "saved.txt"), "a saved needle");
    db = new DbService({
      get: (key: string) => (key === "DB_PATH" ? join(home, ".imbatranim", "db.sqlite") : 24),
    } as unknown as ConfigService<never, true>);
    db.onModuleInit();
    await new DraftsService(db, { names: () => false } as unknown as DesktopLayouts).save(
      { appId: "notepad", instanceId: "w1", windowId: "w1", groups: ["notepad"] },
      { id: "a".repeat(32) },
      { text: "an unsaved needle", version: null, name: "untitled.txt" },
    );
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevRoot;
    db.db.close();
    await fs.rm(home, { recursive: true, force: true });
  });

  it("a backup holds the files and no draft, and says what it left out", async () => {
    const files = new FilesService();
    const backup = new BackupService(
      files,
      new ArchiveService(files),
      db,
      new LogService(),
      makeLocalIdentity(db),
      { run: () => Promise.resolve() } as unknown as DataMovesService,
      new TrashService(files),
    );
    const { stream, done, dispose } = await backup.openBackupStream();
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    await done;
    await dispose();
    const list = execFileSync("tar", ["-tzf", "-"], { input: Buffer.concat(chunks) }).toString();
    expect(list).toContain("./saved.txt");
    expect(list).not.toContain("drafts");
    expect((await backup.info()).excluded).toContain("./.imbatranim/drafts");
  });

  it("Files lists nothing but a hidden folder for them, and its search finds only the saved file", async () => {
    const files = new FilesService();
    const names = (await files.list("home")).map((entry) => entry.name);
    expect(names.filter((name) => !name.startsWith("."))).toEqual(["saved.txt"]);
    const found = JSON.stringify(await files.search("home", "needle", { content: true }));
    expect(found).toContain("saved.txt");
    expect(found).not.toContain("drafts");
  });
});
