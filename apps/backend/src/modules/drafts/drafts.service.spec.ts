import type { ConfigService } from "@nestjs/config";
import * as fs from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";

import { DbService } from "../../db/db.service";
import type { AppIdentity } from "../app-identity/app-identity.types";
import type { DesktopLayouts } from "../desktop-sessions/desktop-layouts.service";
import { DraftsService, type DraftText } from "./drafts.service";

const DAY = 24 * 60 * 60_000;
const START = Date.parse("2026-12-01T08:00:00Z");
const FILE = { root: "home", path: "Documents/plan.txt" };
const NEW_A = { id: "a".repeat(32) };
const NEW_B = { id: "b".repeat(32) };

const copy = (appId: string, instanceId: string): AppIdentity => ({
  appId,
  instanceId,
  windowId: instanceId,
  groups: [appId, "system"],
});
const notepad = copy("notepad", "w1");
const text = (value: string, more: Partial<DraftText> = {}): DraftText => ({
  text: value,
  version: null,
  name: null,
  ...more,
});

describe("DraftsService", () => {
  let home: string;
  let drafts: DraftsService;
  let now: number;
  /** What the windows of the kept desktops name. */
  let named: string[];

  const service = () => {
    const config = {
      get: (key: string) => (key === "DB_PATH" ? join(home, ".imbatranim", "db.sqlite") : undefined),
    } as unknown as ConfigService<never, true>;
    return new DraftsService(new DbService(config), {
      names: (id: string) => named.includes(id),
    } as unknown as DesktopLayouts);
  };
  const onDisk = () => fs.readdir(join(home, ".imbatranim", "drafts"));

  beforeEach(async () => {
    home = await fs.mkdtemp(join(tmpdir(), "imb-drafts-"));
    now = START;
    named = [];
    jest.spyOn(Date, "now").mockImplementation(() => now);
    drafts = service();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await fs.rm(home, { recursive: true, force: true });
  });

  it("gives a file's text back to another window of the app, after a restart too", async () => {
    await drafts.save(notepad, FILE, text("half a plan", { version: "v1" }));
    const other = await service().load(copy("notepad", "w2"), FILE);
    expect(other).toEqual({ text: "half a plan", version: "v1", name: null, savedAt: "2026-12-01T08:00:00.000Z" });
  });

  it("keeps one draft for a file, the last one written", async () => {
    await drafts.save(notepad, FILE, text("one"));
    await drafts.save(copy("notepad", "w2"), FILE, text("two"));
    expect((await drafts.load(notepad, FILE))?.text).toBe("two");
    expect(await onDisk()).toHaveLength(1);
  });

  it("gives no other app the draft, and no other app can drop it", async () => {
    await drafts.save(notepad, FILE, text("mine"));
    await drafts.save(notepad, NEW_A, text("mine too"));
    const editor = copy("code-editor", "w9");
    expect(await drafts.load(editor, FILE)).toBeNull();
    expect(await drafts.load(editor, NEW_A)).toBeNull();
    expect(await drafts.load(editor, NEW_B, [])).toBeNull();
    await drafts.drop(editor, FILE);
    expect((await drafts.load(notepad, FILE))?.text).toBe("mine");
  });

  it("holds 1 MiB, counted in bytes, and refuses one byte more", async () => {
    const full = "ș".repeat(512 * 1024);
    await drafts.save(notepad, FILE, text(full));
    await expect(drafts.save(notepad, FILE, text(`${full}x`))).rejects.toMatchObject({ status: 413 });
    expect((await drafts.load(notepad, FILE))?.text).toBe(full);
  });

  it("is gone once dropped, and dropping nothing is no error", async () => {
    await drafts.save(notepad, FILE, text("mine"));
    await drafts.drop(notepad, FILE);
    await drafts.drop(notepad, FILE);
    expect(await drafts.load(notepad, FILE)).toBeNull();
    expect(await onDisk()).toEqual([]);
  });

  it("keeps a draft for 30 days after it was last written, then deletes it", async () => {
    await drafts.save(notepad, FILE, text("old"));
    now = START + 30 * DAY;
    expect((await drafts.load(notepad, FILE))?.text).toBe("old");
    now = START + 30 * DAY + 1000;
    expect(await drafts.load(notepad, FILE)).toBeNull();
    now += 60 * 60_000;
    await drafts.save(notepad, NEW_A, text("new"));
    expect(await onDisk()).toEqual([expect.stringMatching(/^notepad\.new\./)]);
  });

  it("is private to the machine's user, in a folder of its own", async () => {
    await drafts.save(notepad, FILE, text("mine"));
    const dir = join(home, ".imbatranim", "drafts");
    const [name] = await onDisk();
    expect((await fs.stat(dir)).mode & 0o777).toBe(0o700);
    expect((await fs.stat(join(dir, name))).mode & 0o777).toBe(0o600);
    expect(name).not.toContain("plan");
  });

  it("reads a damaged draft as none", async () => {
    await drafts.save(notepad, FILE, text("mine"));
    const [name] = await onDisk();
    await fs.writeFile(join(home, ".imbatranim", "drafts", name), '{"text": 4');
    expect(await drafts.load(notepad, FILE)).toBeNull();
  });

  describe("a new text whose window is gone", () => {
    it("goes to the next window that asks, once, with its name", async () => {
      await drafts.save(notepad, NEW_A, text("an hour of notes", { name: "untitled.txt" }));
      const next = copy("notepad", "w2");
      expect(await drafts.load(next, NEW_B, ["w2"])).toMatchObject({ text: "an hour of notes", name: "untitled.txt" });
      expect(await drafts.load(copy("notepad", "w3"), { id: "c".repeat(32) }, ["w2", "w3"])).toBeNull();
      expect((await drafts.load(next, NEW_B))?.text).toBe("an hour of notes");
      expect(await onDisk()).toHaveLength(1);
    });

    it("stays with its window while that is open, and is not looked for unless asked", async () => {
      await drafts.save(notepad, NEW_A, text("still typing"));
      expect(await drafts.load(copy("notepad", "w2"), NEW_B, ["w1", "w2"])).toBeNull();
      expect(await drafts.load(copy("notepad", "w2"), NEW_B)).toBeNull();
      expect((await drafts.load(notepad, NEW_A))?.text).toBe("still typing");
    });

    it("belongs to the window that opened it again after a reload", async () => {
      await drafts.save(notepad, NEW_A, text("mine"));
      await drafts.load(copy("notepad", "w1-again"), NEW_A);
      expect(await drafts.load(copy("notepad", "w2"), NEW_B, ["w1-again", "w2"])).toBeNull();
    });

    it("stays with a desktop that is kept, on another device or for the next tab, until that desktop is gone", async () => {
      const [phone, third] = [copy("notepad", "w2"), { id: "c".repeat(32) }];
      await drafts.save(notepad, NEW_A, text("an hour of notes"));
      named = [NEW_A.id];
      expect(await drafts.load(phone, NEW_B, ["w2"])).toBeNull();
      expect((await drafts.load(copy("notepad", "w1-again"), NEW_A, ["w1-again"]))?.text).toBe("an hour of notes");
      named = [];
      expect((await drafts.load(phone, NEW_B, ["w2"]))?.text).toBe("an hour of notes");
      // The text is the phone's now, under the phone's id.
      named = [NEW_B.id];
      expect(await drafts.load(copy("notepad", "w3"), third, ["w3"])).toBeNull();
    });

    it("is the newest of several, and keeps its age", async () => {
      await drafts.save(copy("notepad", "w1"), NEW_A, text("older"));
      now += DAY;
      await drafts.save(copy("notepad", "w2"), NEW_B, text("newer"));
      now += 5 * DAY;
      const asked = await drafts.load(copy("notepad", "w3"), { id: "c".repeat(32) }, ["w3"]);
      expect(asked).toMatchObject({ text: "newer", savedAt: "2026-12-02T08:00:00.000Z" });
    });

    it("is never a file's draft", async () => {
      await drafts.save(notepad, FILE, text("of a file"));
      expect(await drafts.load(copy("notepad", "w2"), NEW_B, ["w2"])).toBeNull();
    });
  });
});
