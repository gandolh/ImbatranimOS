// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PersistedWindow } from "../store/windowStore";

type Row = { tab: string; layout: string | null; leaving: boolean };
type Page = Awaited<ReturnType<typeof load>>;

/** Every request the pages made, in order. */
let requests: string[];
/** What the server answers a tab that asks for a left desktop; "never" keeps it waiting. */
let left: { id: string; layout: string } | null | "never";
/** The last windows written for each desktop. */
let rows: Map<string, Row>;
let writeStatus: number;
/** The folders that windows asked to have again, and what the server's answer waits for. */
let again: { instanceId: string; appId: string; from: string }[];
let againAnswer: Promise<void>;
/** What the server answers when it is asked for the apps, one after the other, and what the left desktop waits for. */
let listings: ({ apps: unknown[]; problems: unknown[] } | "unreadable")[];
let leftAnswer: Promise<void>;
/** The apps the owner's list opens in a new tab. */
let startupApps: string[];

const DESKTOP = "the-desktop-left-1";
const MIN = { width: 240, height: 180 };

function screenOf(width: number, height: number) {
  window.innerWidth = width;
  window.innerHeight = height;
}

/** One page of the browser, signed in: every module as a page load makes it, over the tab's own storage. */
async function load() {
  vi.resetModules();
  const [
    { api },
    { useAuthStore },
    store,
    lib,
    { useLinuxWindowsStore },
    ui,
    startup,
    list,
    copy,
    { createAppInstance },
    { loadMarketplace },
  ] = await Promise.all([
    import("../../lib/axios"),
    import("../../modules/auth/store/authStore"),
    import("../store/windowStore"),
    import("./leftDesktop"),
    import("../../modules/linux-windows/linuxWindowsStore"),
    import("@imbatranim/ui"),
    import("./startup"),
    import("../store/startupStore"),
    import("./desktopLayout"),
    import("../../system/appInstance"),
    import("../registry/marketplace"),
  ]);
  useAuthStore.setState({ authenticated: true });
  if (startupApps?.length) list.useStartupStore.setState({ apps: startupApps });
  api.defaults.adapter = (config) => {
    requests.push(`${config.method} ${config.url}`);
    if (config.url === "/files/grants/again") {
      again.push(JSON.parse(config.data as string) as (typeof again)[number]);
      return againAnswer.then(() => ({ data: "", status: 204, statusText: "No Content", headers: {}, config }));
    }
    const answer = (data: unknown) => ({ data, status: 200, statusText: "OK", headers: {}, config });
    if (config.url === "/marketplace") {
      const listing = listings.shift();
      return listing === "unreadable" ? Promise.reject(new Error("502")) : Promise.resolve(answer(listing));
    }
    if (left === "never") {
      return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), config.timeout));
    }
    return leftAnswer.then(() => answer({ desktop: left }));
  };
  const windows = () => store.useWindowStore.getState().windows;
  /** What App does 500 ms after a change. */
  const changed = async (leaving = false) => {
    store.useWindowStore.getState().persistLayout();
    lib.copyDesktop(leaving);
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(0);
  };
  const open = (appId: string) => store.useWindowStore.getState().openWindow(appId, appId, MIN, MIN);
  const socket = (connected: boolean) => useLinuxWindowsStore.setState({ connected });
  /** What App does first. */
  const start = async () => {
    await lib.restoreDesktop();
    await startup.runStartupApps();
  };
  const state = () => store.useWindowStore.getState();
  const { PAGE_ID } = copy;
  const mods = { ...store, ...lib, ui, PAGE_ID, createAppInstance, loadMarketplace };
  return { ...mods, state, windows, changed, open, socket, start };
}

/** A new tab: nothing in its storage. */
async function newTab(): Promise<Page> {
  sessionStorage.clear();
  const page = await load();
  await page.start();
  return page;
}

const box = (w: { position: { x: number; y: number }; size: { width: number; height: number } }) => [
  w.position.x,
  w.position.y,
  w.size.width,
  w.size.height,
];
const rowOf = (id: string) => {
  const layout = rows.get(id)?.layout;
  return layout ? { id, layout } : null;
};
const win = (appId: string, more: Partial<PersistedWindow> = {}): PersistedWindow => ({
  appId,
  title: appId,
  workspaceId: 1,
  position: { x: 40, y: 50 },
  size: { width: 600, height: 400 },
  isMaximized: false,
  isVisible: true,
  zIndex: 1,
  ...more,
});

// The first page compiles every module, which takes longer than a test may on a busy machine.
beforeAll(async () => {
  await Promise.all([load(), import("./desktopCopy")]);
}, 60_000);

beforeEach(() => {
  vi.useFakeTimers();
  requests = [];
  left = null;
  rows = new Map();
  writeStatus = 204;
  startupApps = [];
  again = [];
  againAnswer = Promise.resolve();
  listings = [];
  leftAnswer = Promise.resolve();
  screenOf(1280, 800);
  sessionStorage.clear();
  localStorage.clear();
  vi.stubGlobal("fetch", (url: string, init: { method: string; body: string }) => {
    const id = url.split("/").at(-1) ?? "";
    requests.push(`${init.method} ${id}`);
    if (writeStatus === 204) rows.set(id, JSON.parse(init.body) as Row);
    return Promise.resolve(new Response(null, { status: writeStatus }));
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a page that loads", () => {
  it("after a reload has the tab's own windows at once and asks nobody", async () => {
    const before = await newTab();
    before.open("files");
    before.state().updatePosition(before.open("terminal"), { x: 300, y: 200 });
    before.state().moveWindowToWorkspace(before.windows()[1].id, 3);
    await before.changed();
    before.socket(true);
    await before.changed(true);
    const id = before.ui.desktopSessionId();

    requests = [];
    left = { id: DESKTOP, layout: JSON.stringify({ windows: [win("notepad")] }) };
    const after = await load();
    void after.start();
    expect(after.windows().map((w) => [w.appId, w.workspaceId, ...box(w)])).toEqual(
      before.windows().map((w) => [w.appId, w.workspaceId, ...box(w)]),
    );
    expect(after.state().activeWorkspace).toBe(3);
    await after.changed();
    after.socket(true);
    await after.changed();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(after.ui.desktopSessionId()).toBe(id);
    expect(requests).toEqual([]);
  });

  it("in a new tab goes on with the desktop that was left: its id, windows, workspace, and no startup apps", async () => {
    const layout = {
      windows: [
        win("terminal", { savedState: "token-1 /srv", zIndex: 4 }),
        win("files", { workspaceId: 2, position: { x: 640, y: 120 }, zIndex: 2, isVisible: false }),
        win("linux:firefox", { workspaceId: 2, linux: { session: DESKTOP, toplevel: 7 } }),
      ],
      snapSplits: {},
      workspace: 2,
      screen: "1280x800",
    };
    left = { id: DESKTOP, layout: JSON.stringify(layout) };
    startupApps = ["calculator"];
    const page = await newTab();
    expect(requests).toEqual(["post /desktop-sessions/left"]);
    expect(page.ui.desktopSessionId()).toBe(DESKTOP);
    expect(page.windows().map((w) => [w.appId, w.workspaceId, w.isVisible, w.savedState, ...box(w)])).toEqual([
      ["terminal", 1, true, "token-1 /srv", 40, 50, 600, 400],
      ["files", 2, false, undefined, 640, 120, 600, 400],
    ]);
    expect(page.state().activeWorkspace).toBe(2);
    expect(page.takeLinuxPlace({ session: DESKTOP, toplevel: 7 })?.position).toEqual({ x: 40, y: 50 });
  });

  it("goes on with a desktop of Linux windows alone, on its workspace, and runs no startup apps", async () => {
    const linux = win("linux:firefox", { workspaceId: 3, linux: { session: DESKTOP, toplevel: 7 } });
    left = { id: DESKTOP, layout: JSON.stringify({ windows: [linux], workspace: 3, screen: "1280x800" }) };
    startupApps = ["calculator"];
    const page = await newTab();
    expect(page.state().activeWorkspace).toBe(3);
    expect(page.windows()).toEqual([]);
  });

  it("in a new tab has two snapped windows with the edge they shared, and keeps it through a reload", async () => {
    const first = await newTab();
    first.socket(true);
    const [files, notes] = ["files", "notepad"].map(first.open);
    first.state().snapWindow(files, "left");
    first.state().snapWindow(notes, "right");
    first.state().setSnapSplit(1, { x: 0.7, left: 0.5, right: 0.5 });
    await first.changed();
    const id = first.ui.desktopSessionId();
    expect(first.windows().map((w) => [w.position.x, w.size.width])).toEqual([
      [0, 896],
      [896, 384],
    ]);

    left = rowOf(id);
    const next = await newTab();
    const splitAndPlaces = (page: Page) => [
      page.state().snapSplits[1],
      page.windows().map((w) => [w.appId, w.snapState, w.position.x, w.size.width]),
    ];
    const kept = [
      { x: 0.7, left: 0.5, right: 0.5 },
      [
        ["files", "left", 0, 896],
        ["notepad", "right", 896, 384],
      ],
    ];
    expect(splitAndPlaces(next)).toEqual(kept);
    const reloaded = await load();
    await reloaded.start();
    expect(splitAndPlaces(reloaded)).toEqual(kept);
  });

  it("starts with the startup apps alone when none was left, and when the answer doesn't come in five seconds", async () => {
    startupApps = ["calculator"];
    const fresh = await newTab();
    expect(fresh.windows().map((w) => w.appId)).toEqual(["calculator"]);

    left = "never";
    sessionStorage.clear();
    const slow = await load();
    let up = false;
    void slow.start().then(() => (up = true));
    await vi.advanceTimersByTimeAsync(4_999);
    expect(up).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(up).toBe(true);
    expect(slow.windows().map((w) => w.appId)).toEqual(["calculator"]);
  });

  it("takes what an older version wrote, and what is no layout at all", async () => {
    left = {
      id: DESKTOP,
      layout: '[{"appId":"files"},{"title":"no app"},null,{"appId":"notepad","zIndex":9,"workspaceId":8}]',
    };
    const page = await newTab();
    expect(page.windows().map((w) => [w.appId, w.title, w.workspaceId, w.isVisible, ...box(w)])).toEqual([
      ["files", "files", 1, true, 0, 0, 800, 600],
      ["notepad", "notepad", 4, true, 0, 0, 800, 600],
    ]);
    expect(page.state().activeWorkspace).toBe(1);

    for (const layout of ["", "not json", "7", '{"windows":"none"}']) {
      left = { id: DESKTOP, layout };
      const empty = await newTab();
      expect(empty.windows()).toEqual([]);
      expect(empty.ui.desktopSessionId()).toBe(DESKTOP);
    }
  });
});

describe("a window whose app was uninstalled meanwhile", () => {
  const listed = (id: string, installed: object | null) => ({
    ...{
      id,
      descriptorId: id,
      descriptorName: id,
      name: id,
      description: "",
      meta: [],
      type: "static",
      icon: "package",
    },
    window: { defaultSize: { w: 800, h: 600 }, minSize: { w: 240, h: 180 } },
    ...{ capabilities: [], multiInstance: false, opens: [], minSystemVersion: 1, ref: "a", runtime: "native" },
    ...{ installed, job: null, server: { state: "stopped" } },
  });
  const build = { ref: "a", buildId: "b1", installedAt: 0, entryPath: "marketplace/apps/x/app.mjs", missing: false };
  /** The desktop from before: a gone app's window, a kept one's and one of the desktop's own. */
  const KEPT = [
    win("slow-clock", { zIndex: 3 }),
    win("orbits", { zIndex: 2, position: { x: 300, y: 90 } }),
    win("notepad", { position: { x: 10, y: 20 } }),
  ];
  const listing = () => ({ apps: [listed("slow-clock", null), listed("orbits", build)], problems: [] });
  const shown = (page: Page) => page.windows().map((w) => [w.appId, w.position.x, w.position.y]);
  const ALL = [
    ["slow-clock", 40, 50],
    ["orbits", 300, 90],
    ["notepad", 10, 20],
  ];
  const reloaded = async () => {
    await newTab();
    sessionStorage.setItem("imbatranimos:window-layout", JSON.stringify(KEPT));
    const page = await load();
    await page.start();
    return page;
  };

  it("closes once the list of apps is read, and leaves the others and the app's remembered place", async () => {
    const places = JSON.stringify([["slow-clock", { position: { x: 1, y: 2 } }]]);
    localStorage.setItem("imbatranimos:window-places:v1", places);
    listings = [listing()];
    const page = await reloaded();
    await vi.advanceTimersByTimeAsync(5000);
    expect(shown(page)).toEqual(ALL);

    await page.loadMarketplace();
    await vi.advanceTimersByTimeAsync(0);
    expect(shown(page)).toEqual(ALL.slice(1));
    expect(localStorage.getItem("imbatranimos:window-places:v1")).toBe(places);
    await page.changed();
    expect(page.loadLayout().map((w) => w.appId)).toEqual(["orbits", "notepad"]);
  });

  it("closes in a new tab too, whose desktop comes after the list", async () => {
    left = { id: DESKTOP, layout: JSON.stringify({ windows: KEPT, workspace: 1, screen: "1280x800" }) };
    let arrive!: () => void;
    leftAnswer = new Promise((resolve) => (arrive = resolve));
    listings = [listing()];
    sessionStorage.clear();
    const page = await load();
    const started = page.start();
    await page.loadMarketplace();
    await vi.advanceTimersByTimeAsync(0);
    expect(page.windows()).toEqual([]);

    arrive();
    await started;
    await vi.advanceTimersByTimeAsync(0);
    expect(shown(page)).toEqual(ALL.slice(1));
  });

  it("waits through a list that can't be read for the next one that can", async () => {
    listings = ["unreadable", listing()];
    const page = await reloaded();
    await expect(page.loadMarketplace()).rejects.toThrow("502");
    await vi.advanceTimersByTimeAsync(0);
    expect(shown(page)).toEqual(ALL);
    await page.loadMarketplace();
    await vi.advanceTimersByTimeAsync(0);
    expect(shown(page)).toEqual(ALL.slice(1));
  });

  it("closes at a later list too, when that is the first without the app", async () => {
    listings = [{ ...listing(), apps: [listed("slow-clock", build), listed("orbits", build)] }, listing()];
    const page = await reloaded();
    await page.loadMarketplace();
    await vi.advanceTimersByTimeAsync(0);
    expect(shown(page)).toEqual(ALL);
    await page.loadMarketplace();
    await vi.advanceTimersByTimeAsync(0);
    expect(shown(page)).toEqual(ALL.slice(1));
  });

  it("goes by the newest list, when the desktop comes after two of them", async () => {
    left = { id: DESKTOP, layout: JSON.stringify({ windows: KEPT, workspace: 1, screen: "1280x800" }) };
    let arrive!: () => void;
    leftAnswer = new Promise((resolve) => (arrive = resolve));
    listings = [{ ...listing(), apps: [listed("slow-clock", build), listed("orbits", build)] }, listing()];
    sessionStorage.clear();
    const page = await load();
    const started = page.start();
    await page.loadMarketplace();
    await page.loadMarketplace();
    arrive();
    await started;
    expect(shown(page)).toEqual(ALL.slice(1));
  });
});

describe("the folder of an opened file", () => {
  const keptIds = () =>
    (JSON.parse(sessionStorage.getItem("imbatranimos:window-layout") ?? "[]") as PersistedWindow[]).map((w) => [
      w.appId,
      w.id,
    ]);
  const idsOf = (page: Page) => page.windows().map((w) => [w.appId, w.id]);

  it("is asked for again after a reload, by the id from before, for the apps that read it", async () => {
    const before = await newTab();
    const [picture, track, note] = ["image-viewer", "media-player", "notepad", "file-manager"].map(before.open);
    await before.changed();
    expect(keptIds()).toEqual([
      ["image-viewer", picture],
      ["media-player", track],
      ["notepad", note],
      ["file-manager", undefined],
    ]);
    expect(again).toEqual([]);

    const after = await load();
    await after.start();
    await vi.advanceTimersByTimeAsync(0);
    const [newPicture, newTrack, newNote] = after.windows().map((w) => w.id);
    expect(after.windows().map((w) => w.id)).not.toContain(picture);
    expect(again).toEqual([
      { instanceId: newPicture, appId: "image-viewer", from: picture },
      { instanceId: newTrack, appId: "media-player", from: track },
      { instanceId: newNote, appId: "notepad", from: note },
    ]);
    expect(keptIds()).toEqual([...idsOf(after).slice(0, 3), ["file-manager", undefined]]);
  });

  it("is asked for by the next tab too, from the server's copy of the desktop", async () => {
    const first = await newTab();
    first.socket(true);
    const picture = first.open("image-viewer");
    first.open("calculator");
    await first.changed();

    left = rowOf(first.ui.desktopSessionId());
    const next = await newTab();
    await vi.advanceTimersByTimeAsync(0);
    expect(again).toEqual([{ instanceId: next.windows()[0].id, appId: "image-viewer", from: picture }]);
  });

  it("comes before the app's first call, and the app goes on without it when it can't be given", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("VITE_API_URL", "http://localhost:3000/api");
    const before = await newTab();
    before.open("image-viewer");
    await before.changed();

    let refuse!: (err: Error) => void;
    againAnswer = new Promise((_, reject) => (refuse = reject));
    const sent: string[] = [];
    vi.stubGlobal("fetch", (input: string | Request) => {
      sent.push(new URL(typeof input === "string" ? input : input.url, "http://localhost").pathname);
      return Promise.resolve(new Response("[]", { status: 201, headers: { "Content-Type": "application/json" } }));
    });
    const after = await load();
    await after.start();
    const [{ id }] = after.windows();
    const listing = after.createAppInstance("image-viewer", id).http.get("/files");
    await vi.advanceTimersByTimeAsync(1000);
    expect(again).toHaveLength(1);
    expect(sent).toEqual([]);

    refuse(new Error("Request failed with status code 500"));
    await expect(listing).resolves.toMatchObject({ status: 201 });
    expect(sent.at(-1)).toMatch(/\/files$/);
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("is not asked for by a layout from before, nor for an app that doesn't read it", async () => {
    await newTab();
    const older = [win("image-viewer"), win("calculator", { id: "old-1" }), win("notepad", { id: 7 as never })];
    sessionStorage.setItem("imbatranimos:window-layout", JSON.stringify(older));
    const after = await load();
    await after.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(after.windows().map((w) => w.appId)).toEqual(["image-viewer", "calculator", "notepad"]);
    expect(again).toEqual([]);
  });
});

describe("another screen", () => {
  it("a phone fills itself with each window, and back at the first size the first places are there", async () => {
    screenOf(1600, 1000);
    const big = await newTab();
    big.socket(true);
    const [files, notes, small, whole] = ["files", "notepad", "calculator", "terminal"].map(big.open);
    big.state().snapWindow(files, "left");
    big.state().snapWindow(notes, "right");
    big.state().setSnapSplit(1, { x: 0.7, left: 0.5, right: 0.5 });
    big.state().updatePosition(small, { x: 1300, y: 700 });
    big.state().maximizeWindow(whole);
    big.state().moveWindowToWorkspace(whole, 2);
    await big.changed();
    const places = big.windows().map((w) => [w.appId, w.isMaximized, w.snapState, ...box(w)]);
    const id = big.ui.desktopSessionId();

    screenOf(390, 844);
    left = rowOf(id);
    const phone = await newTab();
    phone.socket(true);
    expect(phone.windows().map((w) => [w.appId, w.isMaximized, w.snapState, ...box(w)])).toEqual(
      ["files", "notepad", "calculator", "terminal"].map((app) => [app, true, undefined, 0, 0, 390, 788]),
    );
    phone.open("calendar");
    await phone.changed();

    screenOf(1600, 1000);
    left = rowOf(id);
    const back = await newTab();
    expect(back.windows().map((w) => [w.appId, w.isMaximized, w.snapState, ...box(w)])).toEqual([
      ...places,
      ["calendar", true, undefined, 0, 0, 1600, 956],
    ]);
    expect(back.state().snapSplits[1]?.x).toBe(0.7);
  });

  it("a maximised or snapped window keeps its own place of each size through a smaller screen and back", async () => {
    screenOf(1600, 1000);
    const big = await newTab();
    big.socket(true);
    const [notes, files] = ["notepad", "files"].map(big.open);
    for (const id of [notes, files]) {
      big.state().updatePosition(id, { x: 700, y: 300 });
      big.state().updateSize(id, { width: 760, height: 560 });
    }
    big.state().maximizeWindow(notes);
    big.state().snapWindow(files, "left");
    await big.changed();
    const id = big.ui.desktopSessionId();

    screenOf(1280, 800);
    left = rowOf(id);
    const small = await newTab();
    small.socket(true);
    small.state().restoreWindow(small.windows()[0].id);
    expect(box(small.windows()[0])).toEqual([520, 300, 760, 560]);
    small.state().updatePosition(small.windows()[0].id, { x: 10, y: 20 });
    small.state().maximizeWindow(small.windows()[0].id);
    await small.changed();

    screenOf(1600, 1000);
    left = rowOf(id);
    const back = await newTab();
    back.state().restoreWindow(back.windows()[0].id);
    back.state().unsnap(back.windows()[1].id);
    expect(back.windows().map(box)).toEqual([
      [700, 300, 760, 560],
      [700, 300, 760, 560],
    ]);
  });

  it("a smaller one shows each window whole, a Linux one too, and keeps the large one's places", async () => {
    const at = { position: { x: 1500, y: 700 }, size: { width: 900, height: 700 } };
    const linux = win("linux:firefox", { ...at, linux: { session: DESKTOP, toplevel: 7 } });
    const layout = JSON.stringify({ windows: [win("files", at), linux], workspace: 1, screen: "2400x1400" });
    left = { id: DESKTOP, layout };
    const page = await newTab();
    page.socket(true);
    expect(box(page.windows()[0])).toEqual([380, 56, 900, 700]);
    const place = page.takeLinuxPlace({ session: DESKTOP, toplevel: 7 });
    expect(place && box(place)).toEqual([380, 56, 900, 700]);

    const firefox = page.open("linux:firefox");
    page.state().adoptLinuxWindow(firefox, { session: DESKTOP, toplevel: 7 }, place);
    await page.changed();
    screenOf(2400, 1400);
    left = rowOf(DESKTOP);
    const back = await newTab();
    expect(box(back.windows()[0])).toEqual([1500, 700, 900, 700]);
    const first = back.takeLinuxPlace({ session: DESKTOP, toplevel: 7 });
    expect(first && box(first)).toEqual([1500, 700, 900, 700]);
  });
});

describe("the server's copy", () => {
  it("is written when something changed, never for an empty desktop, and taken back when all is closed", async () => {
    const page = await newTab();
    page.socket(true);
    requests = [];
    await page.changed();
    await page.changed(true);
    expect(requests).toEqual([]);

    const id = page.ui.desktopSessionId();
    const files = page.open("files");
    await page.changed();
    await page.changed();
    page.state().setWindowProgress(files, { state: "normal", value: 40 });
    await page.changed();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(requests).toEqual([`PUT ${id}`]);
    expect(rows.get(id)).toMatchObject({ tab: page.PAGE_ID, leaving: false });

    page.state().setActiveWorkspace(4);
    await page.changed();
    expect(JSON.parse(rows.get(id)?.layout ?? "")).toMatchObject({ workspace: 4, screen: "1280x800" });

    page.state().closeWindow(files);
    await page.changed();
    expect(rows.get(id)?.layout).toBeNull();
  });

  it("is written again within 30 seconds when a write failed", async () => {
    const page = await newTab();
    page.socket(true);
    writeStatus = 503;
    page.open("files");
    await page.changed();
    writeStatus = 204;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(rows.get(page.ui.desktopSessionId())?.layout).toContain('"files"');
  });

  it("two tabs side by side each write their own desktop, also after a reload of both", async () => {
    const tabs: { page: Page; storage: [string, string][] }[] = [];
    const stored = () => Object.keys(sessionStorage).map((k): [string, string] => [k, sessionStorage.getItem(k) ?? ""]);
    const into = (storage: [string, string][]) => {
      sessionStorage.clear();
      for (const [k, v] of storage) sessionStorage.setItem(k, v);
    };
    for (const app of ["files", "notepad"]) {
      const page = await newTab();
      page.open(app);
      await page.changed();
      tabs.push({ page, storage: stored() });
    }
    const ids = [];
    for (const { storage } of tabs) {
      into(storage);
      const page = await load();
      await page.start();
      page.state().updatePosition(page.windows()[0].id, { x: 11 * (ids.length + 1), y: 60 });
      await page.changed();
      ids.push(page.ui.desktopSessionId());
    }
    const kept = ids.map((id) => (JSON.parse(rows.get(id)?.layout ?? "") as { windows: PersistedWindow[] }).windows);
    expect(kept.map((windows) => windows.map((w) => [w.appId, w.position.x]))).toEqual([
      [["files", 11]],
      [["notepad", 22]],
    ]);
  });

  it("without a windows socket is written every 30 seconds, and given up when the page goes", async () => {
    const page = await newTab();
    page.open("files");
    await page.changed();
    page.socket(false);
    requests = [];
    await vi.advanceTimersByTimeAsync(90_000);
    expect(requests).toHaveLength(3);
    await page.changed(true);
    expect(rows.get(page.ui.desktopSessionId())?.leaving).toBe(true);

    page.socket(true);
    requests = [];
    await vi.advanceTimersByTimeAsync(90_000);
    expect(requests).toEqual([]);
    page.socket(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(requests).toHaveLength(1);
  });

  it("of a desktop another tab has is refused, and after 90 seconds this tab is a desktop of its own", async () => {
    const page = await newTab();
    const id = page.ui.desktopSessionId();
    writeStatus = 409;
    page.open("files");
    await page.changed();
    await vi.advanceTimersByTimeAsync(89_000);
    expect(page.ui.desktopSessionId()).toBe(id);
    writeStatus = 409;
    await vi.advanceTimersByTimeAsync(1_000);
    writeStatus = 204;
    expect(page.ui.desktopSessionId()).not.toBe(id);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(rows.has(id)).toBe(false);
    expect(rows.get(page.ui.desktopSessionId())?.layout).toContain('"files"');
  });
});
