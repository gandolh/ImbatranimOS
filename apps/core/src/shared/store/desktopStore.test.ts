// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ prefs: {} as Record<string, string> }));

vi.mock("../../lib/axios", () => ({
  api: {
    get: () => Promise.resolve({ data: server.prefs }),
    put: () => Promise.resolve({ data: { written: 0 } }),
    delete: () => Promise.resolve({ data: null }),
  },
}));

const { hydratePrefs, readPref, writePref } = await import("../../lib/prefs");
const { launcherFileName, migrateDesktopStore, useDesktopStore } = await import("./desktopStore");
const { rehydrateDotfileStores } = await import("./dotfiles");
const { APP_ID_MIGRATIONS_KEY, RETIRED_APP_IDS } = await import("./retiredApps");

const KEY = "desktop-storage";

const VERSION_1 = {
  state: {
    iconPositions: {
      "sticky-notes": { x: 8, y: 8, pinned: false },
      notepad: { x: 648, y: 320, pinned: true },
      terminal: { x: 828, y: 526, pinned: true },
      calculator: { x: 288, y: 138, pinned: true },
      "linux:firefox": { x: 328, y: 392, pinned: false },
      "linux:org.gnome.TextEditor": { x: 408, y: 8, pinned: false },
      orbits: { x: 416, y: 400, pinned: false },
      "markdown-editor": { x: 96, y: 592, pinned: false },
    },
  },
  version: 1,
};

describe("launcherFileName", () => {
  it("names a launcher after the app id, with : turned into -", () => {
    expect(launcherFileName("notepad")).toBe("notepad.desktop");
    expect(launcherFileName("linux:firefox")).toBe("linux-firefox.desktop");
    expect(launcherFileName("linux:org.gnome.TextEditor")).toBe("linux-org.gnome.TextEditor.desktop");
  });
});

describe("migrateDesktopStore", () => {
  it("moves today's keys to launcher file names and keeps every pin", () => {
    const next = migrateDesktopStore(VERSION_1.state, 1);
    expect(next.iconPositions).toEqual({
      "sticky-notes.desktop": { x: 8, y: 8, pinned: false },
      "notepad.desktop": { x: 648, y: 320, pinned: true },
      "terminal.desktop": { x: 828, y: 526, pinned: true },
      "calculator.desktop": { x: 288, y: 138, pinned: true },
      "linux-firefox.desktop": { x: 328, y: 392, pinned: false },
      "linux-org.gnome.TextEditor.desktop": { x: 408, y: 8, pinned: false },
      "orbits.desktop": { x: 416, y: 400, pinned: false },
      "markdown-editor.desktop": { x: 96, y: 592, pinned: false },
    });
    expect(next.seeded).toBe(false);
    expect(next.launched).toEqual([]);
  });

  it("unpins a version 0 store and renames its keys", () => {
    const next = migrateDesktopStore({ iconPositions: { notepad: { x: 8, y: 8 } } }, 0);
    expect(next.iconPositions).toEqual({ "notepad.desktop": { x: 8, y: 8, pinned: false } });
  });

  it("leaves a key that is already a file name alone, and its pin wins", () => {
    const next = migrateDesktopStore(
      {
        iconPositions: {
          "notepad.desktop": { x: 1, y: 2, pinned: true },
          notepad: { x: 8, y: 8, pinned: false },
        },
      },
      1,
    );
    expect(next.iconPositions).toEqual({ "notepad.desktop": { x: 1, y: 2, pinned: true } });
  });

  it("reads an empty store", () => {
    expect(migrateDesktopStore(undefined, 1)).toEqual({ iconPositions: {}, seeded: false, launched: [] });
  });
});

describe("the desktop store's dotfile", () => {
  beforeEach(() => {
    localStorage.clear();
    useDesktopStore.setState({ iconPositions: {}, seeded: false, launched: [] });
  });

  it("migrates a version 1 copy but writes nothing back before the server's copy is read", async () => {
    const stale = JSON.stringify(VERSION_1);
    writePref(KEY, stale);
    await useDesktopStore.persist.rehydrate();
    expect(useDesktopStore.getState().iconPositions["notepad.desktop"]).toEqual({ x: 648, y: 320, pinned: true });
    expect(readPref(KEY)).toBe(stale);
  });

  it("after sign-in migrates the server's copy, writes version 2 and moves a pending retired pair", async () => {
    const done = RETIRED_APP_IDS.filter(([from]) => from !== "markdown-editor").map(([f, t]) => `${f}>${t}`);
    const v1 = {
      ...VERSION_1,
      state: {
        iconPositions: { ...VERSION_1.state.iconPositions, notepad: { x: 8, y: 200, pinned: false } },
      },
    };
    v1.state.iconPositions["markdown-editor"] = { x: 96, y: 592, pinned: true };
    server.prefs = {
      [KEY]: JSON.stringify(v1),
      [APP_ID_MIGRATIONS_KEY]: JSON.stringify({ done }),
    };

    await hydratePrefs();
    await rehydrateDotfileStores();

    const { iconPositions } = useDesktopStore.getState();
    expect(iconPositions["notepad.desktop"]).toEqual({ x: 96, y: 592, pinned: true });
    expect(iconPositions["markdown-editor.desktop"]).toBeUndefined();
    expect(iconPositions["calculator.desktop"]).toEqual({ x: 288, y: 138, pinned: true });

    const written = JSON.parse(readPref(KEY) ?? "{}") as { version: number; state: Record<string, unknown> };
    expect(written.version).toBe(2);
    expect(written.state).toMatchObject({ seeded: false, launched: [] });
    expect(Object.keys(written.state.iconPositions as object)).toContain("linux-firefox.desktop");
  });
});

describe("a damaged saved desktop", () => {
  const good = { x: 8, y: 200, pinned: true };
  const read = async (state: unknown, version = 2) => {
    writePref(KEY, JSON.stringify({ state, version }));
    await useDesktopStore.persist.rehydrate();
    const { iconPositions, seeded, launched } = useDesktopStore.getState();
    return { iconPositions, seeded, launched };
  };

  beforeEach(() => {
    localStorage.clear();
    useDesktopStore.setState({ iconPositions: {}, seeded: false, launched: [] });
  });

  it.each([null, 7, {}, { x: 1 }, { x: "8", y: 8 }, { x: null, y: 8 }])(
    "loses the icon position %j and keeps the others",
    async (bad) => {
      const state = { iconPositions: { "a.desktop": bad, "b.desktop": good }, seeded: true, launched: ["b"] };
      expect(await read(state)).toEqual({ iconPositions: { "b.desktop": good }, seeded: true, launched: ["b"] });
    },
  );

  it.each([null, "x", { 0: 1 }])("keeps what was launched when all positions are %j", async (bad) => {
    expect(await read({ iconPositions: bad, seeded: true, launched: ["b"] })).toEqual({
      iconPositions: {},
      seeded: true,
      launched: ["b"],
    });
  });

  it.each([null, "b", { 0: "b" }])("keeps the positions when launched is %j", async (bad) => {
    expect(await read({ iconPositions: { "b.desktop": good }, seeded: 1, launched: bad })).toEqual({
      iconPositions: { "b.desktop": good },
      seeded: false,
      launched: [],
    });
  });

  it("keeps the good positions of an older version too", async () => {
    expect(await read({ iconPositions: { a: null, b: good } }, 1)).toEqual({
      iconPositions: { "b.desktop": good },
      seeded: false,
      launched: [],
    });
  });

  it.each([null, "x", undefined])("opens on the defaults when the whole state is %j", async (state) => {
    expect(await read(state)).toEqual({ iconPositions: {}, seeded: false, launched: [] });
  });
});

describe("noteLaunched", () => {
  beforeEach(() => {
    useDesktopStore.setState({ iconPositions: {}, seeded: false, launched: [] });
  });

  it("adds each id once and records the seeding", () => {
    useDesktopStore.getState().noteLaunched(["notepad", "terminal"], true);
    useDesktopStore.getState().noteLaunched(["notepad", "paint"]);
    expect(useDesktopStore.getState().launched).toEqual(["notepad", "terminal", "paint"]);
    expect(useDesktopStore.getState().seeded).toBe(true);
  });

  it("changes nothing when nothing is new", () => {
    useDesktopStore.getState().noteLaunched(["notepad"], true);
    const before = useDesktopStore.getState();
    useDesktopStore.getState().noteLaunched(["notepad"], true);
    expect(useDesktopStore.getState()).toBe(before);
  });
});
