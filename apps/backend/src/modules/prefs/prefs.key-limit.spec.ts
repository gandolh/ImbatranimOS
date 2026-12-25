import * as fs from "node:fs";
import * as os from "node:os";
import { join } from "node:path";
import { BadRequestException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { DbService } from "../../db/db.service";
import type { PrefEntryDto } from "./dto/prefs.dto";
import { PrefsService } from "./prefs.service";

const keys = (from: number, to: number): PrefEntryDto[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ key: `made-up-${from + i}`, value: `{"n":${from + i}}` }));

describe("PrefsService key limit", () => {
  let dir: string;
  let db: DbService;
  let prefs: PrefsService;
  let heard: string[];

  const rows = () => db.db.prepare("SELECT key, value, updated_at FROM prefs ORDER BY key").all();

  /** Rows as an older server left them, with a time that a new write would change. */
  const stored = (entries: PrefEntryDto[]) => {
    const insert = db.db.prepare("INSERT INTO prefs (key, value, updated_at) VALUES (?, ?, '2026-01-02 03:04:05')");
    for (const { key, value } of entries) insert.run(key, value);
  };

  beforeEach(() => {
    dir = fs.mkdtempSync(join(os.tmpdir(), "imb-prefs-limit-"));
    const config = {
      get: (key: string) => (key === "DB_PATH" ? join(dir, "db.sqlite") : 24),
    } as unknown as ConfigService<never, true>;
    db = new DbService(config);
    db.onModuleInit();
    prefs = new PrefsService(db);
    heard = [];
    prefs.onChange((key) => heard.push(key));
  });

  afterEach(() => {
    db.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("refuses 300 new keys, and keeps none of them", () => {
    expect(() => prefs.put(keys(1, 300))).toThrow(BadRequestException);
    expect(rows()).toEqual([]);
    expect(heard).toEqual([]);
  });

  it("takes the 256th key", () => {
    stored(keys(1, 255));
    expect(prefs.put(keys(256, 256)).written).toBe(1);
    expect(prefs.get("made-up-256")).toBe('{"n":256}');
  });

  it("refuses the 257th key with the rest of its write, and tells nobody", () => {
    stored(keys(1, 256));
    const before = rows();
    expect(() => prefs.put([{ key: "made-up-1", value: "changed" }, ...keys(257, 257)])).toThrow(BadRequestException);
    expect(rows()).toEqual(before);
    expect(heard).toEqual([]);
  });

  it("changes a value in a full store", () => {
    stored(keys(1, 256));
    prefs.put([{ key: "made-up-1", value: "changed" }]);
    expect(prefs.get("made-up-1")).toBe("changed");
    expect(heard).toEqual(["made-up-1"]);
  });

  it("changes a value in a store that holds more, removes nothing from it and adds nothing to it", () => {
    stored(keys(1, 300));
    prefs.put([{ key: "made-up-300", value: "changed" }]);
    expect(prefs.get("made-up-300")).toBe("changed");
    const before = rows();
    expect(before).toHaveLength(300);
    expect(() => prefs.put(keys(301, 301))).toThrow(BadRequestException);
    expect(rows()).toEqual(before);
  });
});
