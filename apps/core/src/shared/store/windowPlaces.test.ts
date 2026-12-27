// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readWindowPlace, rememberWindowPlace } from "./windowPlaces";

const KEY = "imbatranimos:window-places:v1";
const FILES = { position: { x: 640, y: 40 }, size: { width: 900, height: 700 }, maximized: false };
const NOTES = { position: { x: 10, y: 20 }, size: { width: 300, height: 200 }, maximized: true };

const blocked = () => {
  throw new DOMException("The operation is insecure.", "SecurityError");
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("an app's remembered place", () => {
  it("comes back for that app and no other", () => {
    rememberWindowPlace("files", FILES);
    rememberWindowPlace("notepad", NOTES);
    expect(readWindowPlace("files")).toEqual(FILES);
    expect(readWindowPlace("notepad")).toEqual(NOTES);
    expect(readWindowPlace("terminal")).toBeNull();
  });

  it("is the last one written", () => {
    rememberWindowPlace("files", FILES);
    rememberWindowPlace("files", { ...FILES, position: { x: 5, y: 6 } });
    expect(readWindowPlace("files")?.position).toEqual({ x: 5, y: 6 });
  });

  it("may be a position alone", () => {
    rememberWindowPlace("linux:foot", { position: { x: 7, y: 8 } });
    expect(readWindowPlace("linux:foot")).toEqual({ position: { x: 7, y: 8 } });
  });

  it("is never that of a Linux app without a name: none is read, and what is stored stays as it is", () => {
    const stored = JSON.stringify([
      ["files", FILES],
      ["linux:app", { position: { x: 1, y: 2 } }],
      ["linux:foot", { position: { x: 7, y: 8 } }],
    ]);
    localStorage.setItem(KEY, stored);
    expect(readWindowPlace("linux:app")).toBeNull();
    rememberWindowPlace("linux:app", { position: { x: 3, y: 4 } });
    expect(localStorage.getItem(KEY)).toBe(stored);
    rememberWindowPlace("notepad", NOTES);
    expect(localStorage.getItem(KEY)).toBe(`${stored.slice(0, -1)},${JSON.stringify(["notepad", NOTES])}]`);
  });

  it("is read from this version's key only", () => {
    const stored = JSON.stringify([["files", FILES]]);
    localStorage.setItem("imbatranimos:window-places", stored);
    localStorage.setItem("imbatranimos:window-places:v2", stored);
    expect(readWindowPlace("files")).toBeNull();
    localStorage.setItem(KEY, stored);
    expect(readWindowPlace("files")).toEqual(FILES);
  });
});

describe("blocked storage", () => {
  it("that refuses a read has no place, and loses nothing it held", () => {
    rememberWindowPlace("files", FILES);
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    expect(readWindowPlace("files")).toBeNull();
    read.mockRestore();
    expect(readWindowPlace("files")).toEqual(FILES);
  });

  it("that refuses a write keeps the place from before", () => {
    rememberWindowPlace("files", FILES);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    rememberWindowPlace("files", NOTES);
    expect(readWindowPlace("files")).toEqual(FILES);
  });

  it("that can't be reached at all has no place, before and after a write", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(blocked);
    expect(readWindowPlace("files")).toBeNull();
    rememberWindowPlace("files", FILES);
    expect(readWindowPlace("files")).toBeNull();
  });
});

describe("storage that holds rubbish", () => {
  it.each([
    ["no JSON", "{files:"],
    ["an empty text", ""],
    ["null", "null"],
    ["a number", "7"],
    ["an object", JSON.stringify({ files: FILES })],
    ["a list of other things", JSON.stringify([null, 3, "files", [], ["files"], [4, FILES], { appId: "files" }])],
  ])("%s: has no place, and the next write works", (_name, stored) => {
    localStorage.setItem(KEY, stored);
    expect(readWindowPlace("files")).toBeNull();
    rememberWindowPlace("files", FILES);
    expect(readWindowPlace("files")).toEqual(FILES);
  });

  it.each([
    ["no position", { size: FILES.size }],
    ["a position that was NaN", { ...FILES, position: { x: Number.NaN, y: 40 } }],
    ["a position of text", { ...FILES, position: { x: "640", y: "40" } }],
    ["a size that was NaN", { ...FILES, size: { width: 900, height: Number.NaN } }],
    ["a negative size", { ...FILES, size: { width: -900, height: 700 } }],
    ["no height at all", { ...FILES, size: { width: 900, height: 0 } }],
    ["a size that is no size", { ...FILES, size: "900x700" }],
    ["maximized as text", { ...FILES, maximized: "false" }],
  ])("%s: only that app's place is gone", (_name, place) => {
    localStorage.setItem(
      KEY,
      JSON.stringify([
        ["files", place],
        ["notepad", NOTES],
      ]),
    );
    expect(readWindowPlace("files")).toBeNull();
    expect(readWindowPlace("notepad")).toEqual(NOTES);
  });

  it("never gets there by a write: a place with no real numbers leaves the one from before", () => {
    rememberWindowPlace("files", FILES);
    rememberWindowPlace("files", { ...FILES, position: { x: Number.NaN, y: 0 } });
    rememberWindowPlace("files", { ...FILES, size: { width: Number.POSITIVE_INFINITY, height: 10 } });
    rememberWindowPlace("files", { ...FILES, size: { width: 100, height: -10 } });
    expect(readWindowPlace("files")).toEqual(FILES);
  });

  it("keeps a place off the screen or far away as it is: fitting it is the window's business", () => {
    const far = { position: { x: -4000, y: 1e9 }, size: { width: 1e9, height: 5 }, maximized: false };
    rememberWindowPlace("files", far);
    expect(readWindowPlace("files")).toEqual(far);
  });
});

describe("the limit of 200 apps", () => {
  const fill = (n: number) => {
    for (let i = 0; i < n; i++) rememberWindowPlace(`app-${i}`, { position: { x: i, y: 0 } });
  };

  it("drops the oldest", () => {
    fill(201);
    expect(readWindowPlace("app-0")).toBeNull();
    expect(readWindowPlace("app-1")?.position.x).toBe(1);
    expect(readWindowPlace("app-200")?.position.x).toBe(200);
  });

  it("counts an app closed again as new", () => {
    fill(200);
    rememberWindowPlace("app-0", { position: { x: 77, y: 0 } });
    rememberWindowPlace("late", { position: { x: 1, y: 1 } });
    expect(readWindowPlace("app-0")?.position.x).toBe(77);
    expect(readWindowPlace("app-1")).toBeNull();
    expect(readWindowPlace("app-2")?.position.x).toBe(2);
  });
});
