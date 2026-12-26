// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DraftOf, SystemHttp } from "@imbatranim/ui";
import { useWindowStore } from "../shared/store/windowStore";
import { createSystemDrafts, draftsDropped } from "./drafts";

const FILE: DraftOf = { root: "home", path: "a.txt" };
const NEW: DraftOf = { id: "f".repeat(32) };
const SIZE = { width: 400, height: 300 };

/** The server's drafts by path or id, what each call asked, and calls that wait for `open()`. */
let kept: Map<string, string>;
let asked: { open?: string[] }[];
let gate: Promise<void> | null;

const nameOf = (of: { path?: string; id?: string }) => of.id ?? of.path ?? "";
const http = {
  put: async (_url: string, body: { path?: string; id?: string; text: string }) => {
    await gate;
    kept.set(nameOf(body), body.text);
    return { data: undefined, status: 204, headers: {} };
  },
  post: async (_url: string, body: { path?: string; id?: string; open?: string[] }) => {
    asked.push(body);
    const text = kept.get(nameOf(body));
    const draft = text === undefined ? null : { text, version: null, name: null, savedAt: "" };
    return { data: { draft }, status: 200, headers: {} };
  },
  delete: async (_url: string, config: { params: { path?: string; id?: string } }) => {
    await gate;
    kept.delete(nameOf(config.params));
    return { data: undefined, status: 204, headers: {} };
  },
} as unknown as SystemHttp;

const store = () => useWindowStore.getState();
const open = () => store().openWindow("notepad", "Notepad", SIZE, SIZE);
/** As the kit's guard has it: marked while the text is unsaved, and "Don't save" lets the window go. */
const giveUp = (id: string) => {
  store().setWindowUnsaved(id, true);
  store().closeWindow(id);
};
const settle = () => new Promise((r) => setTimeout(r, 0));

/** The browser's locks as two tabs share them. */
function fakeLocks(held: string[]) {
  const request = async (name: string, work: () => Promise<void>) => {
    held.push(name);
    await work();
    held.splice(held.indexOf(name), 1);
  };
  vi.stubGlobal("navigator", { locks: { request, query: async () => ({ held: held.map((name) => ({ name })) }) } });
}

beforeEach(() => {
  kept = new Map();
  asked = [];
  gate = null;
  useWindowStore.setState({ windows: [], closeGuards: {}, pendingCloses: new Set() });
});
afterEach(() => vi.unstubAllGlobals());

describe("the drafts of a window that closes", () => {
  it("go when its text was given up: the ones it wrote and the ones it brought back", async () => {
    kept.set("a.txt", "brought back");
    const id = open();
    const drafts = createSystemDrafts(http, id);
    await drafts.load(FILE);
    await drafts.save(NEW, { text: "written" });
    giveUp(id);
    await draftsDropped();
    expect([...kept]).toEqual([]);
    expect(draftsDropped()).toBeNull();
  });

  it("stay when it had no mark, as after its app broke, and when another window closes", async () => {
    const id = open();
    const other = open();
    const drafts = createSystemDrafts(http, id);
    await drafts.save(FILE, { text: "written" });
    giveUp(other);
    store().closeWindow(id);
    await settle();
    expect([...kept.keys()]).toEqual(["a.txt"]);
  });

  it("stay on the server for a file the window never touched", async () => {
    kept.set("b.txt", "somebody's");
    const id = open();
    await createSystemDrafts(http, id).save(FILE, { text: "written" });
    giveUp(id);
    await draftsDropped();
    expect([...kept.keys()]).toEqual(["b.txt"]);
  });
});

it("a drop waits for the save that is under way, so nothing comes back after it", async () => {
  let letGo = () => {};
  gate = new Promise((resolve) => (letGo = resolve));
  const drafts = createSystemDrafts(http, open());
  const saved = drafts.save(FILE, { text: "late" });
  gate = null;
  const dropped = drafts.drop(FILE);
  await settle();
  letGo();
  await Promise.all([saved, dropped]);
  expect([...kept]).toEqual([]);
});

it("a save that fails does not hold up the next call", async () => {
  const drafts = createSystemDrafts(
    { ...http, put: () => Promise.reject(new Error("offline")) } as unknown as SystemHttp,
    open(),
  );
  await expect(drafts.save(FILE, { text: "x" })).rejects.toThrow("offline");
  expect(await drafts.load(FILE)).toBeNull();
});

describe("looking for a text a tab left behind", () => {
  it("names the windows of this tab and, by their locks, of the others", async () => {
    const held = ["imbatranim-window:other-tab", "something-else"];
    fakeLocks(held);
    const mine = open();
    await createSystemDrafts(http, mine).load(NEW, { left: true });
    expect(asked[0].open?.sort()).toEqual([mine, "other-tab"].sort());
  });

  it("names this tab's windows where the browser has no locks", async () => {
    vi.stubGlobal("navigator", {});
    const mine = open();
    await createSystemDrafts(http, mine).load(NEW, { left: true });
    expect(asked[0].open).toEqual([mine]);
  });

  it("happens only when the app asks for it", async () => {
    await createSystemDrafts(http, open()).load(NEW);
    expect(asked[0]).not.toHaveProperty("open");
  });

  it("a window with a draft holds its lock until it closes", async () => {
    const held: string[] = [];
    fakeLocks(held);
    const id = open();
    const drafts = createSystemDrafts(http, id);
    expect(held).toEqual([]);
    await drafts.save(NEW, { text: "a" });
    await drafts.save(NEW, { text: "ab" });
    expect(held).toEqual([`imbatranim-window:${id}`]);
    store().closeWindow(id);
    await settle();
    expect(held).toEqual([]);
  });
});
