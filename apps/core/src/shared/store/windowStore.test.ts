// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearLayout,
  computeSnapGeometry,
  fullScreenArea,
  fullScreenOnTop,
  loadLayout,
  saveLayout,
  topVisibleWindowId,
  nextSnapState,
  openingPlace,
  setMinSizeResolver,
  TASKBAR_HEIGHT,
  taskbarHeight,
  titleBarHeight,
  TITLEBAR_MIN_VISIBLE,
  useWindowStore,
} from "./windowStore";
import { useIntentStore } from "./intentStore";

const DEFAULT = { width: 800, height: 600 };
const MIN = { width: 320, height: 200 };

function resetStores() {
  useWindowStore.setState({
    windows: [],
    activeWorkspace: 1,
    preMaximizeStates: {},
    preSnapStates: {},
    closeGuards: {},
    pendingCloses: new Set(),
    showDesktopStash: {},
    nextZIndex: 1,
  });
  useIntentStore.setState({ intents: new Map() });
  setMinSizeResolver(() => ({ width: 240, height: 180 }));
  localStorage.clear();
}

/** The tab's kept layout without what an older version never wrote: where a window goes back to. */
function asAnOlderVersionKeptIt() {
  const windows = loadLayout().map((w) => ({ ...w, floating: undefined }));
  window.sessionStorage.setItem("imbatranimos:window-layout", JSON.stringify(windows));
}

beforeEach(resetStores);

describe("focusWindow", () => {
  it("does not churn zIndex when the target is already the top-most window", () => {
    const { openWindow, focusWindow } = useWindowStore.getState();
    const a = openWindow("files", "A", DEFAULT, MIN);
    const b = openWindow("files", "B", DEFAULT, MIN);

    const before = useWindowStore.getState().nextZIndex;
    focusWindow(b);
    expect(useWindowStore.getState().nextZIndex).toBe(before);

    focusWindow(a);
    expect(useWindowStore.getState().nextZIndex).toBe(before + 1);
    const win = useWindowStore.getState().windows.find((w) => w.id === a)!;
    expect(win.zIndex).toBe(before);
  });
});

describe("restoreWindow", () => {
  it("restores the exact pre-maximize geometry when it exists", () => {
    const { openWindow, maximizeWindow, restoreWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);
    const original = useWindowStore.getState().windows.find((w) => w.id === id)!;
    const pos = original.position;
    const size = original.size;

    maximizeWindow(id);
    restoreWindow(id);

    const win = useWindowStore.getState().windows.find((w) => w.id === id)!;
    expect(win.isMaximized).toBe(false);
    expect(win.position).toEqual(pos);
    expect(win.size).toEqual(size);
  });

  it("falls back to a centered floating size when the pre-maximize state is gone", () => {
    const { openWindow, maximizeWindow, restoreWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);

    maximizeWindow(id);
    useWindowStore.setState({ preMaximizeStates: {} });

    restoreWindow(id);

    const win = useWindowStore.getState().windows.find((w) => w.id === id)!;
    expect(win.isMaximized).toBe(false);
    expect(win.size.width).toBeLessThan(window.innerWidth);
    expect(win.size.width).toBeGreaterThanOrEqual(360);
    expect(win.size.height).toBeGreaterThanOrEqual(240);
  });
});

describe("a maximised window that is snapped", () => {
  const { innerWidth, innerHeight } = window;
  const store = () => useWindowStore.getState();
  const shown = () => {
    const { position, size, isMaximized, snapState } = store().windows[0];
    return { position, size, isMaximized, snapState };
  };

  beforeEach(() => {
    window.innerWidth = 1600;
    window.innerHeight = 1000;
  });
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
  });

  it("goes back, once it is out of the half, to the place and size from before it was maximised", () => {
    const id = store().openWindow("files", "A", DEFAULT, MIN);
    store().updatePosition(id, { x: 620, y: 30 });
    store().updateSize(id, { width: 960, height: 700 });
    store().maximizeWindow(id);
    store().snapWindow(id, "left");
    expect(shown()).toEqual({
      position: { x: 0, y: 0 },
      size: { width: 800, height: 956 },
      isMaximized: false,
      snapState: "left",
    });
    expect(store().preMaximizeStates).toEqual({});

    store().snapWindow(id, "tl");
    store().unsnap(id);
    expect(shown()).toEqual({
      position: { x: 620, y: 30 },
      size: { width: 960, height: 700 },
      isMaximized: false,
      snapState: undefined,
    });
  });

  it("goes where un-maximising would have put it when a reload lost the place from before", () => {
    const id = store().openWindow("files", "A", DEFAULT, MIN);
    store().maximizeWindow(id);
    useWindowStore.setState({ preMaximizeStates: {} });
    store().snapWindow(id, "right");
    store().unsnap(id);
    expect(shown()).toEqual({
      position: { x: 200, y: 119 },
      size: { width: 1200, height: 717 },
      isMaximized: false,
      snapState: undefined,
    });
  });
});

describe("a snapped window that is maximised", () => {
  const { innerWidth, innerHeight } = window;
  const store = () => useWindowStore.getState();
  const shown = (id: string) => {
    const { position, size, isMaximized, snapState } = store().windows.find((w) => w.id === id)!;
    return { position, size, isMaximized, snapState };
  };
  const OWN = {
    position: { x: 620, y: 30 },
    size: { width: 960, height: 700 },
    isMaximized: false,
    snapState: undefined,
  };
  /** A window at its own place and size, snapped to the left half (800 by 956). */
  const snapped = () => {
    const id = store().openWindow("files", "A", DEFAULT, MIN);
    store().updatePosition(id, OWN.position);
    store().updateSize(id, OWN.size);
    store().snapWindow(id, "left");
    return id;
  };

  beforeEach(() => {
    window.sessionStorage.clear();
    window.innerWidth = 1600;
    window.innerHeight = 1000;
  });
  afterEach(() => {
    window.sessionStorage.clear();
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
  });

  it("goes back to the place and size from before it was snapped, not to its half", () => {
    const id = snapped();
    store().maximizeWindow(id);
    expect(shown(id)).toEqual({
      position: { x: 0, y: 0 },
      size: { width: 1600, height: 956 },
      isMaximized: true,
      snapState: undefined,
    });
    expect(store().preSnapStates).toEqual({});
    store().restoreWindow(id);
    expect(shown(id)).toEqual(OWN);
  });

  it("has them too when it is snapped again and let go", () => {
    const id = snapped();
    store().maximizeWindow(id);
    store().snapWindow(id, "right");
    store().unsnap(id);
    expect(shown(id)).toEqual(OWN);
  });

  it("closed then: the app's next window goes back to them", () => {
    const id = snapped();
    store().maximizeWindow(id);
    store().closeWindow(id);
    const next = store().openWindow("files", "A", DEFAULT, MIN);
    expect(shown(next).isMaximized).toBe(true);
    store().restoreWindow(next);
    expect(shown(next)).toEqual(OWN);
  });

  it("keeps its half when an older layout has no place from before it was snapped", () => {
    snapped();
    store().persistLayout();
    asAnOlderVersionKeptIt();
    useWindowStore.setState({ windows: [], preMaximizeStates: {}, preSnapStates: {}, nextZIndex: 1 });
    store().restoreLayout();
    const { id } = store().windows[0];
    store().maximizeWindow(id);
    store().restoreWindow(id);
    expect(shown(id)).toEqual({
      position: { x: 0, y: 0 },
      size: { width: 800, height: 956 },
      isMaximized: false,
      snapState: undefined,
    });
  });
});

describe("a reload of a maximised or snapped window", () => {
  const { innerWidth, innerHeight } = window;
  const store = () => useWindowStore.getState();
  const OWN = { position: { x: 260, y: 98 }, size: { width: 760, height: 560 } };
  const FLOATING = { ...OWN, isMaximized: false, snapState: undefined };
  const shown = () => {
    const { position, size, isMaximized, snapState } = store().windows[0];
    return { position, size, isMaximized, snapState };
  };
  const placed = () => {
    const id = store().openWindow("notepad", "Notepad", DEFAULT, MIN);
    store().updatePosition(id, OWN.position);
    store().updateSize(id, OWN.size);
    return id;
  };
  /** The page again: the store is new, the tab's storage is what it kept. */
  const reload = () => {
    store().persistLayout();
    useWindowStore.setState({ windows: [], preMaximizeStates: {}, preSnapStates: {}, nextZIndex: 1 });
    store().restoreLayout();
    return store().windows[0].id;
  };

  beforeEach(() => {
    window.sessionStorage.clear();
    window.innerWidth = 1280;
    window.innerHeight = 1000;
  });
  afterEach(() => {
    window.sessionStorage.clear();
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
  });

  it("snapped, then maximised: Restore gives its own place and size", () => {
    const id = placed();
    store().snapWindow(id, "left");
    store().maximizeWindow(id);
    store().restoreWindow(reload());
    expect(shown()).toEqual(FLOATING);
  });

  it("maximised: Restore gives its own place and size", () => {
    store().maximizeWindow(placed());
    store().restoreWindow(reload());
    expect(shown()).toEqual(FLOATING);
  });

  it("snapped: letting go of the half gives its own place and size", () => {
    store().snapWindow(placed(), "left");
    store().unsnap(reload());
    expect(shown()).toEqual(FLOATING);
  });

  it("snapped, and maximised after the reload: Restore gives its own place and size", () => {
    store().snapWindow(placed(), "right");
    const id = reload();
    store().maximizeWindow(id);
    store().restoreWindow(id);
    expect(shown()).toEqual(FLOATING);
  });

  it("maximised, across two reloads in a row", () => {
    store().maximizeWindow(placed());
    reload();
    store().restoreWindow(reload());
    expect(shown()).toEqual(FLOATING);
  });
});

describe("a full-screen window", () => {
  const { innerWidth, innerHeight, matchMedia } = window;
  const store = () => useWindowStore.getState();
  const state = (id: string) => {
    const { position, size, isMaximized, snapState } = store().windows.find((w) => w.id === id)!;
    return { position, size, isMaximized, snapState };
  };
  beforeEach(() => {
    window.innerWidth = 1600;
    window.innerHeight = 1000;
  });
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
    window.matchMedia = matchMedia;
  });

  it.each([
    ["floating", () => undefined],
    ["snapped", (id: string) => store().snapWindow(id, "tr")],
    ["maximised", (id: string) => store().maximizeWindow(id)],
    ["maximised from a half", (id: string) => (store().snapWindow(id, "left"), store().maximizeWindow(id))],
  ])("goes back to being %s, with the place it would restore to", (_from, put) => {
    const id = store().openWindow("linux:mpv", "Film", DEFAULT, MIN, { x: 310, y: 45 });
    put(id);
    const [was, maximised, snapped] = [state(id), store().preMaximizeStates, store().preSnapStates];

    store().setFullScreen(id, true);
    expect(store().windows[0].fullScreen).toBe(true);
    expect(state(id)).toEqual(was);

    store().setFullScreen(id, false);
    expect(store().windows[0].fullScreen).toBeFalsy();
    expect(state(id)).toEqual(was);
    expect([store().preMaximizeStates, store().preSnapStates]).toEqual([maximised, snapped]);
  });

  it("fills the tab, and ends above the taskbar on a touch-only screen", () => {
    expect(fullScreenArea()).toEqual({ position: { x: 0, y: 0 }, size: { width: 1600, height: 1000 } });
    window.matchMedia = ((query: string) => ({ matches: query.includes("pointer: coarse") })) as never;
    expect(fullScreenArea()).toEqual({ position: { x: 0, y: 0 }, size: { width: 1600, height: 944 } });
  });

  it("is on top until another window is, on its own workspace only", () => {
    const film = store().openWindow("linux:mpv", "Film", DEFAULT, MIN);
    const notes = store().openWindow("notepad", "Notes", DEFAULT, MIN);
    store().setFullScreen(film, true);
    expect(fullScreenOnTop(store())).toBe(false);
    store().focusWindow(film);
    expect(fullScreenOnTop(store())).toBe(true);
    store().setActiveWorkspace(2);
    expect(fullScreenOnTop(store())).toBe(false);
    store().setActiveWorkspace(1);
    expect(fullScreenOnTop(store())).toBe(true);
    store().hideWindow(film);
    expect(fullScreenOnTop(store())).toBe(false);

    const other = store().openWindow("linux:mpv", "Other film", DEFAULT, MIN);
    store().setFullScreen(other, true);
    expect(fullScreenOnTop(store())).toBe(true);
    store().focusWindow(notes);
    expect(fullScreenOnTop(store())).toBe(false);
    store().closeWindow(notes);
    expect(fullScreenOnTop(store())).toBe(true);
    expect(store().windows.map((w) => w.fullScreen)).toEqual([true, true]);
  });

  it("has its dialog in the middle of the screen, not of the place it goes back to", () => {
    const film = store().openWindow("linux:mpv", "Film", DEFAULT, MIN, { x: 0, y: 0 });
    store().setFullScreen(film, true);
    const dialog = store().openWindow("linux:mpv", "Open", { width: 400, height: 200 }, MIN, undefined, {
      parentId: film,
    });
    expect(state(dialog).position).toEqual({ x: 600, y: 400 });
  });
});

describe("closeWindow cleanup", () => {
  it("clears the pending intent for the closed window", () => {
    const { openWindow, closeWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);

    useIntentStore.getState().setIntent(id, { openPath: "a.txt", root: "home" });
    expect(useIntentStore.getState().intents.has(id)).toBe(true);

    closeWindow(id);

    expect(useIntentStore.getState().intents.has(id)).toBe(false);
    expect(useWindowStore.getState().windows.find((w) => w.id === id)).toBeUndefined();
  });
});

describe("async close guards", () => {
  it("a guardless window still closes in the same tick", () => {
    const { openWindow, closeWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);
    closeWindow(id);
    expect(useWindowStore.getState().windows).toHaveLength(0);
  });

  it("a sync-true guard closes in the same tick; sync-false aborts", () => {
    const { openWindow, closeWindow, registerCloseGuard } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);

    registerCloseGuard(id, () => false);
    closeWindow(id);
    expect(useWindowStore.getState().windows).toHaveLength(1);

    registerCloseGuard(id, () => true);
    closeWindow(id);
    expect(useWindowStore.getState().windows).toHaveLength(0);
  });

  it("a settled-false promise aborts the close with every store untouched", async () => {
    const { openWindow, closeWindow, registerCloseGuard } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);
    useIntentStore.getState().setIntent(id, { openPath: "a.txt", root: "home" });

    let settle!: (v: boolean) => void;
    registerCloseGuard(
      id,
      () =>
        new Promise<boolean>((resolve) => {
          settle = resolve;
        }),
    );
    closeWindow(id);
    expect(useWindowStore.getState().windows).toHaveLength(1);
    expect(useWindowStore.getState().pendingCloses.has(id)).toBe(true);

    settle(false);
    await Promise.resolve();
    expect(useWindowStore.getState().windows).toHaveLength(1);
    expect(useWindowStore.getState().pendingCloses.has(id)).toBe(false);
    expect(useIntentStore.getState().intents.has(id)).toBe(true);
    expect(useWindowStore.getState().closeGuards[id]).toBeDefined();
  });

  it("a settled-true promise closes, and cleanup fires exactly once", async () => {
    const { openWindow, closeWindow, registerCloseGuard } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);
    useIntentStore.getState().setIntent(id, { openPath: "a.txt", root: "home" });

    let calls = 0;
    let settle!: (v: boolean) => void;
    registerCloseGuard(id, () => {
      calls++;
      return new Promise<boolean>((resolve) => {
        settle = resolve;
      });
    });
    closeWindow(id);
    settle(true);
    await Promise.resolve();

    expect(useWindowStore.getState().windows).toHaveLength(0);
    expect(useWindowStore.getState().pendingCloses.has(id)).toBe(false);
    expect(useIntentStore.getState().intents.has(id)).toBe(false);
    expect(useWindowStore.getState().closeGuards[id]).toBeUndefined();
    expect(calls).toBe(1);
  });

  it("a second close request for a pending id is a no-op (no stacked dialogs)", async () => {
    const { openWindow, closeWindow, registerCloseGuard } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);

    let calls = 0;
    let settle!: (v: boolean) => void;
    registerCloseGuard(id, () => {
      calls++;
      return new Promise<boolean>((resolve) => {
        settle = resolve;
      });
    });
    closeWindow(id);
    closeWindow(id);
    expect(calls).toBe(1);
    expect(useWindowStore.getState().windows).toHaveLength(1);

    settle(true);
    await Promise.resolve();
    expect(useWindowStore.getState().windows).toHaveLength(0);
  });

  it("a rejecting guard answers nothing — the window stays open and can close later", async () => {
    const { openWindow, closeWindow, registerCloseGuard } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);

    registerCloseGuard(id, () => Promise.reject(new Error("guard exploded")));
    closeWindow(id);
    await Promise.resolve();
    await Promise.resolve();
    expect(useWindowStore.getState().windows).toHaveLength(1);
    expect(useWindowStore.getState().pendingCloses.has(id)).toBe(false);

    registerCloseGuard(id, () => true);
    closeWindow(id);
    expect(useWindowStore.getState().windows).toHaveLength(0);
  });
});

describe("asking the windows with unsaved work", () => {
  type Question = { id: string; answer: (ok: boolean) => void };

  /** A window whose guard notes that it was asked and waits for the test's answer. */
  function editor(title: string, questions: Question[], unsaved = true): string {
    const { openWindow, registerCloseGuard, setWindowUnsaved } = useWindowStore.getState();
    const id = openWindow("notepad", title, DEFAULT, MIN);
    registerCloseGuard(id, () => new Promise<boolean>((answer) => questions.push({ id, answer })));
    if (unsaved) setWindowUnsaved(id, true);
    return id;
  }
  /** Two timers in a row: the store waits for one of its own after each answer. */
  const tick = async () => {
    for (let i = 0; i < 2; i++) await new Promise((r) => setTimeout(r, 0));
  };
  const ids = () => useWindowStore.getState().windows.map((w) => w.id);

  it("answers yes at once, in the same tick, when no window has any, and runs no guard", () => {
    const questions: Question[] = [];
    editor("Terminal", questions, false);
    const linux = editor("GIMP", questions, false);
    useWindowStore.getState().adoptLinuxWindow(linux, { session: "s", toplevel: 1 });

    expect(useWindowStore.getState().askUnsaved()).toBe(true);
    expect(questions).toEqual([]);
  });

  it("asks two in the list's order, the second only after the first said yes, and closes none", async () => {
    const questions: Question[] = [];
    const a = editor("A", questions);
    const clean = editor("Terminal", questions, false);
    const b = editor("B", questions);
    useWindowStore.getState().focusWindow(a);
    useWindowStore.getState().focusWindow(clean);

    const verdict = useWindowStore.getState().askUnsaved();
    await tick();
    expect(questions.map((q) => q.id)).toEqual([a]);
    expect(topVisibleWindowId()).toBe(a);
    questions[0].answer(true);
    await tick();
    expect(questions.map((q) => q.id)).toEqual([a, b]);
    expect(topVisibleWindowId()).toBe(b);
    questions[1].answer(true);

    await expect(verdict).resolves.toBe(true);
    expect(ids()).toEqual([a, clean, b]);
  });

  it("shows a minimised window and goes to another workspace to ask, and a no puts both back", async () => {
    const questions: Question[] = [];
    const store = useWindowStore.getState();
    const minimised = editor("A", questions);
    store.hideWindow(minimised);
    store.setActiveWorkspace(3);
    const elsewhere = editor("B", questions);
    store.setActiveWorkspace(1);
    const front = editor("Terminal", questions, false);
    const before = useWindowStore.getState().windows;

    const verdict = store.askUnsaved();
    await tick();
    expect(topVisibleWindowId()).toBe(minimised);
    questions[0].answer(true);
    await tick();
    expect(useWindowStore.getState().activeWorkspace).toBe(3);
    expect(topVisibleWindowId()).toBe(elsewhere);
    questions[1].answer(false);

    await expect(verdict).resolves.toBe(false);
    expect(useWindowStore.getState().windows).toEqual(before);
    expect(topVisibleWindowId()).toBe(front);
    expect(window.sessionStorage.getItem("imbatranimos:active-workspace")).toBe("1");
  });

  it("the rest of the click that answered raises its own window, and the next one still comes to the front", async () => {
    const questions: Question[] = [];
    const { askUnsaved, focusWindow, setActiveWorkspace, hideWindow } = useWindowStore.getState();
    const a = editor("A", questions);
    hideWindow(a);
    setActiveWorkspace(2);
    const b = editor("B", questions);
    const before = useWindowStore.getState().windows;
    /** A browser runs the promises between two listeners of one click; the window's own listener comes after. */
    const restOfTheClick = async (id: string) => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
      focusWindow(id);
    };

    const verdict = askUnsaved();
    await tick();
    questions[0].answer(true);
    await restOfTheClick(a);
    await tick();
    expect(useWindowStore.getState().activeWorkspace).toBe(2);
    expect(topVisibleWindowId()).toBe(b);

    questions[1].answer(false);
    await restOfTheClick(b);
    await expect(verdict).resolves.toBe(false);
    expect(useWindowStore.getState().windows).toEqual(before);
  });

  it("a close request for the window being asked does nothing, so a later no still finds it open", async () => {
    const questions: Question[] = [];
    const a = editor("A", questions);
    editor("B", questions);

    const verdict = useWindowStore.getState().askUnsaved();
    await tick();
    useWindowStore.getState().closeWindow(a);
    expect(questions).toHaveLength(1);
    questions[0].answer(true);
    await tick();
    questions[1].answer(false);

    await expect(verdict).resolves.toBe(false);
    expect(ids()).toContain(a);
    useWindowStore.getState().closeWindow(a);
    expect(questions).toHaveLength(3);
  });

  it("a guard that breaks counts as a no, and the next ask starts over", async () => {
    const questions: Question[] = [];
    const a = editor("A", questions);
    useWindowStore.getState().registerCloseGuard(a, () => Promise.reject(new Error("app crashed")));
    await expect(useWindowStore.getState().askUnsaved()).resolves.toBe(false);

    useWindowStore.getState().registerCloseGuard(a, () => true);
    await expect(useWindowStore.getState().askUnsaved()).resolves.toBe(true);
  });

  it("answers no to a second ask while the first is open", async () => {
    const questions: Question[] = [];
    editor("A", questions);
    const verdict = useWindowStore.getState().askUnsaved();
    await tick();
    expect(useWindowStore.getState().askUnsaved()).toBe(false);
    expect(questions).toHaveLength(1);
    questions[0].answer(true);
    await expect(verdict).resolves.toBe(true);
  });

  it("the mark is not in the layout a reload restores", () => {
    editor("A", []);
    saveLayout(useWindowStore.getState().windows);
    expect(loadLayout()).toHaveLength(1);
    expect(loadLayout()[0]).not.toHaveProperty("unsaved");
  });
});

describe("reflowToViewport", () => {
  it("re-fits a maximized window to the new usable desktop", () => {
    const { openWindow, maximizeWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);
    maximizeWindow(id);

    useWindowStore.setState((s) => ({
      windows: s.windows.map((w) => (w.id === id ? { ...w, size: { width: 5000, height: 5000 } } : w)),
    }));
    useWindowStore.getState().reflowToViewport();

    const win = useWindowStore.getState().windows.find((w) => w.id === id)!;
    expect(win.size).toEqual({
      width: window.innerWidth,
      height: window.innerHeight - TASKBAR_HEIGHT,
    });
    expect(win.position).toEqual({ x: 0, y: 0 });
  });

  it("retiles a snapped window to the current snap geometry", () => {
    const { openWindow, snapWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);
    snapWindow(id, "left");
    useWindowStore.setState((s) => ({
      windows: s.windows.map((w) => (w.id === id ? { ...w, size: { width: 1, height: 1 } } : w)),
    }));

    useWindowStore.getState().reflowToViewport();

    const win = useWindowStore.getState().windows.find((w) => w.id === id)!;
    expect({ position: win.position, size: win.size }).toEqual(computeSnapGeometry("left"));
    expect(useWindowStore.getState().preSnapStates[id]).toBeDefined();
  });

  it("shrinks a floater only when it overflows, and keeps the title bar reachable", () => {
    const { openWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", { width: 300, height: 200 }, MIN);
    const before = useWindowStore.getState().windows.find((w) => w.id === id)!;
    const keptSize = before.size;

    useWindowStore.setState((s) => ({
      windows: s.windows.map((w) =>
        w.id === id
          ? {
              ...w,
              position: { x: window.innerWidth + 500, y: window.innerHeight + 500 },
              size: { width: window.innerWidth + 400, height: window.innerHeight + 400 },
            }
          : w,
      ),
    }));
    useWindowStore.getState().reflowToViewport();
    let win = useWindowStore.getState().windows.find((w) => w.id === id)!;
    expect(win.size.width).toBeLessThanOrEqual(window.innerWidth);
    expect(win.size.height).toBeLessThanOrEqual(window.innerHeight - TASKBAR_HEIGHT);
    expect(win.position.y).toBeLessThanOrEqual(window.innerHeight - TASKBAR_HEIGHT - TITLEBAR_MIN_VISIBLE);
    expect(win.position.x).toBeGreaterThanOrEqual(0);

    const arr = useWindowStore.getState().windows;
    useWindowStore.getState().reflowToViewport();
    expect(useWindowStore.getState().windows).toBe(arr);

    useWindowStore.setState((s) => ({
      windows: s.windows.map((w) => (w.id === id ? { ...w, size: keptSize } : w)),
    }));
    useWindowStore.getState().reflowToViewport();
    win = useWindowStore.getState().windows.find((w) => w.id === id)!;
    expect(win.size).toEqual(keptSize);
  });

  it("minSize wins over the viewport: the window overflows but its position clamps", () => {
    setMinSizeResolver(() => ({
      width: window.innerWidth + 200,
      height: window.innerHeight + 200,
    }));
    const { openWindow } = useWindowStore.getState();
    const id = openWindow("files", "A", DEFAULT, MIN);
    useWindowStore.setState((s) => ({
      windows: s.windows.map((w) =>
        w.id === id
          ? {
              ...w,
              position: { x: 300, y: window.innerHeight * 2 },
              size: { width: window.innerWidth + 200, height: window.innerHeight + 200 },
            }
          : w,
      ),
    }));

    useWindowStore.getState().reflowToViewport();

    const win = useWindowStore.getState().windows.find((w) => w.id === id)!;
    expect(win.size.width).toBe(window.innerWidth + 200);
    expect(win.position.x).toBe(0);
    expect(win.position.y).toBeLessThanOrEqual(window.innerHeight - TASKBAR_HEIGHT - TITLEBAR_MIN_VISIBLE);
  });
});

describe("snapped windows share their edge", () => {
  const { innerWidth, innerHeight } = window;
  const store = () => useWindowStore.getState();
  const open = (region?: "left" | "right" | "tl" | "br") => {
    const id = store().openWindow("files", region ?? "floating", DEFAULT, MIN);
    if (region) store().snapWindow(id, region);
    return id;
  };
  /** Left, top, width and height of the window. */
  const box = (id: string) => {
    const { position, size } = store().windows.find((w) => w.id === id)!;
    return [position.x, position.y, size.width, size.height];
  };
  const at70 = { x: 0.7, left: 0.5, right: 0.5 };
  const LAYOUT = "imbatranimos:window-layout";
  const LINES = "imbatranimos:snap-splits";

  beforeEach(() => {
    window.innerWidth = 1600;
    window.innerHeight = 1000;
    sessionStorage.clear();
    useWindowStore.setState({ snapSplits: {} });
  });
  afterEach(() => {
    window.innerWidth = innerWidth;
    window.innerHeight = innerHeight;
  });

  it("moves every window on the line together, and no other window or workspace", () => {
    const [files, quarter, notes, floating] = [open("left"), open("tl"), open("right"), open()];
    const elsewhere = open("right");
    store().moveWindowToWorkspace(elsewhere, 2);
    const before = box(floating);
    store().setSnapSplit(1, at70);
    expect([files, quarter, notes].map(box)).toEqual([
      [0, 0, 1120, 956],
      [0, 0, 1120, 478],
      [1120, 0, 480, 956],
    ]);
    expect(box(floating)).toEqual(before);
    expect(box(elsewhere)).toEqual([800, 0, 800, 956]);
  });

  it("gives a window snapped later the side as it is, on that workspace", () => {
    open("left");
    store().setSnapSplit(1, at70);
    const later = open("right");
    expect(box(later)).toEqual([1120, 0, 480, 956]);
    store().moveWindowToWorkspace(later, 2);
    expect(box(later)).toEqual([800, 0, 800, 956]);
    store().moveWindowToWorkspace(later, 1);
    expect(box(later)).toEqual([1120, 0, 480, 956]);
  });

  it("keeps its share in a smaller browser window", () => {
    const [files, notes] = [open("left"), open("right")];
    store().setSnapSplit(1, at70);
    window.innerWidth = 1000;
    window.innerHeight = 744;
    store().reflowToViewport();
    expect([box(files), box(notes)]).toEqual([
      [0, 0, 700, 700],
      [700, 0, 300, 700],
    ]);
  });

  it.each([
    ["closes", (id: string) => store().closeWindow(id)],
    ["is let go", (id: string) => store().unsnap(id)],
    ["is taken off its half", (id: string) => store().releaseSnap(id)],
    ["is maximised", (id: string) => store().maximizeWindow(id)],
    ["goes to another workspace", (id: string) => store().moveWindowToWorkspace(id, 3)],
  ])("goes back to half when the last snapped window %s, not before", (_how, leave) => {
    const [files, notes] = [open("left"), open("right")];
    store().setSnapSplit(1, at70);
    store().closeWindow(files);
    expect(box(notes)).toEqual([1120, 0, 480, 956]);
    leave(notes);
    store().setActiveWorkspace(1);
    expect(box(open("left"))).toEqual([0, 0, 800, 956]);
  });

  const reload = () => {
    useWindowStore.setState({ windows: [], snapSplits: {} });
    store().restoreLayout();
    store().reflowToViewport();
    return store().windows.map((w) => box(w.id));
  };
  const halves = [
    [0, 0, 800, 956],
    [800, 0, 800, 956],
  ];

  it("stays through a reload", () => {
    open("left");
    open("right");
    store().setSnapSplit(1, at70);
    store().persistLayout();
    expect(reload()).toEqual([
      [0, 0, 1120, 956],
      [1120, 0, 480, 956],
    ]);
  });

  it("is kept beside the windows, which stay the plain list a shell without lines reads", () => {
    open("left");
    open("right");
    store().setSnapSplit(1, at70);
    store().persistLayout();
    const kept = JSON.parse(sessionStorage.getItem(LAYOUT)!) as { appId: string; snapState: string }[];
    expect(kept.map((w) => [w.appId, w.snapState])).toEqual([
      ["files", "left"],
      ["files", "right"],
    ]);
  });

  it.each([
    ["nothing is kept for them", null],
    ["what is kept is not JSON", "{"],
    ["what is kept is no object", "null"],
  ])("is half when %s", (_what, lines) => {
    const kept = { appId: "files", title: "", workspaceId: 1, isMaximized: false, isVisible: true, zIndex: 1 };
    const place = { position: { x: 0, y: 0 }, size: DEFAULT };
    sessionStorage.setItem(
      LAYOUT,
      JSON.stringify([
        { ...kept, ...place, snapState: "left" },
        { ...kept, ...place, snapState: "right" },
      ]),
    );
    if (lines !== null) sessionStorage.setItem(LINES, lines);
    expect(reload()).toEqual(halves);
  });

  it("is half through a reload once the windows it was set for are gone", () => {
    const [files, notes] = [open("left"), open("right")];
    store().setSnapSplit(1, at70);
    store().persistLayout();
    store().closeWindow(files);
    store().closeWindow(notes);
    open("left");
    open("right");
    store().persistLayout();
    expect(reload()).toEqual(halves);
  });

  it("leaves the tab with the layout on a log-off", () => {
    open("left");
    store().setSnapSplit(1, at70);
    store().persistLayout();
    expect([LAYOUT, LINES].map((key) => sessionStorage.getItem(key) === null)).toEqual([false, false]);
    clearLayout();
    expect([LAYOUT, LINES].map((key) => sessionStorage.getItem(key))).toEqual([null, null]);
  });

  it("lets a window off its half where it is", () => {
    const id = open("right");
    store().releaseSnap(id);
    expect(store().windows[0].snapState).toBeUndefined();
    expect(box(id)).toEqual([800, 0, 800, 956]);
    expect(store().preSnapStates).toEqual({});
  });
});

describe("nextSnapState", () => {
  it("floating: left/right snap halves, up maximizes, down minimizes", () => {
    const w = { isMaximized: false };
    expect(nextSnapState(w, "left")).toEqual({ type: "snap", region: "left" });
    expect(nextSnapState(w, "right")).toEqual({ type: "snap", region: "right" });
    expect(nextSnapState(w, "up")).toEqual({ type: "maximize" });
    expect(nextSnapState(w, "down")).toEqual({ type: "minimize" });
  });

  it("halves: up/down reach quarters, opposite arrow unsnaps", () => {
    const left = { snapState: "left" as const, isMaximized: false };
    expect(nextSnapState(left, "up")).toEqual({ type: "snap", region: "tl" });
    expect(nextSnapState(left, "down")).toEqual({ type: "snap", region: "bl" });
    expect(nextSnapState(left, "right")).toEqual({ type: "unsnap" });
    expect(nextSnapState(left, "left")).toEqual({ type: "none" });

    const right = { snapState: "right" as const, isMaximized: false };
    expect(nextSnapState(right, "up")).toEqual({ type: "snap", region: "tr" });
    expect(nextSnapState(right, "down")).toEqual({ type: "snap", region: "br" });
    expect(nextSnapState(right, "left")).toEqual({ type: "unsnap" });
  });

  it("quarters: vertical arrows walk the column, horizontal arrows cross", () => {
    expect(nextSnapState({ snapState: "tl", isMaximized: false }, "down")).toEqual({
      type: "snap",
      region: "left",
    });
    expect(nextSnapState({ snapState: "tl", isMaximized: false }, "up")).toEqual({
      type: "maximize",
    });
    expect(nextSnapState({ snapState: "bl", isMaximized: false }, "up")).toEqual({
      type: "snap",
      region: "left",
    });
    expect(nextSnapState({ snapState: "bl", isMaximized: false }, "down")).toEqual({
      type: "minimize",
    });
    expect(nextSnapState({ snapState: "tr", isMaximized: false }, "left")).toEqual({
      type: "snap",
      region: "tl",
    });
    expect(nextSnapState({ snapState: "bl", isMaximized: false }, "right")).toEqual({
      type: "snap",
      region: "br",
    });
  });

  it("maximized: down restores, sideways goes to a half, up is a no-op", () => {
    const max = { isMaximized: true };
    expect(nextSnapState(max, "down")).toEqual({ type: "restore" });
    expect(nextSnapState(max, "left")).toEqual({ type: "snap", region: "left" });
    expect(nextSnapState(max, "right")).toEqual({ type: "snap", region: "right" });
    expect(nextSnapState(max, "up")).toEqual({ type: "none" });
  });
});

describe("toggleShowDesktop", () => {
  it("hides everything visible, then brings the same stack back in order", () => {
    const { openWindow, toggleShowDesktop } = useWindowStore.getState();
    const a = openWindow("files", "A", DEFAULT, MIN);
    const b = openWindow("notepad", "B", DEFAULT, MIN);
    const c = openWindow("terminal", "C", DEFAULT, MIN);

    toggleShowDesktop();
    expect(useWindowStore.getState().windows.every((w) => !w.isVisible)).toBe(true);

    useWindowStore.getState().toggleShowDesktop();
    const wins = useWindowStore.getState().windows;
    expect(wins.every((w) => w.isVisible)).toBe(true);
    const z = (id: string) => wins.find((w) => w.id === id)!.zIndex;
    expect(z(a)).toBeLessThan(z(b));
    expect(z(b)).toBeLessThan(z(c));
  });

  it("a window opened between the presses makes the second press hide again", () => {
    const { openWindow, toggleShowDesktop } = useWindowStore.getState();
    openWindow("files", "A", DEFAULT, MIN);
    toggleShowDesktop();
    const late = useWindowStore.getState().openWindow("notepad", "B", DEFAULT, MIN);
    useWindowStore.getState().toggleShowDesktop();
    const wins = useWindowStore.getState().windows;
    expect(wins.every((w) => !w.isVisible)).toBe(true);
    useWindowStore.getState().toggleShowDesktop();
    expect(useWindowStore.getState().windows.find((w) => w.id === late)!.isVisible).toBe(true);
  });

  it("ids closed while stashed are skipped on restore", () => {
    const { openWindow, toggleShowDesktop } = useWindowStore.getState();
    const a = openWindow("files", "A", DEFAULT, MIN);
    const b = openWindow("notepad", "B", DEFAULT, MIN);
    toggleShowDesktop();
    useWindowStore.getState().closeWindow(a);
    useWindowStore.getState().toggleShowDesktop();
    const wins = useWindowStore.getState().windows;
    expect(wins.find((w) => w.id === a)).toBeUndefined();
    expect(wins.find((w) => w.id === b)!.isVisible).toBe(true);
  });
});

describe("intent re-delivery", () => {
  it("overwrites a pending payload so a later delivery to an open window wins", () => {
    const { setIntent, consumeIntent } = useIntentStore.getState();
    const id = "win-1";

    setIntent(id, { openPath: "a.txt", root: "home" });
    setIntent(id, { openPath: "b.txt", root: "home" });
    expect(useIntentStore.getState().intents.get(id)).toEqual({ openPath: "b.txt", root: "home" });

    expect(consumeIntent(id)).toEqual({ openPath: "b.txt", root: "home" });
    expect(useIntentStore.getState().intents.has(id)).toBe(false);

    setIntent(id, { openPath: "c.txt", root: "home" });
    expect(useIntentStore.getState().intents.get(id)).toEqual({ openPath: "c.txt", root: "home" });
  });
});

describe("Linux apps' windows and the saved layout", () => {
  beforeEach(() => {
    resetStores();
    window.sessionStorage.clear();
  });

  it("leaves them out of the layout a reload restores", () => {
    const s = useWindowStore.getState();
    s.openWindow("notes", "Notes", DEFAULT, MIN);
    s.openWindow("linux:foot", "foot", DEFAULT, MIN);
    useWindowStore.getState().persistLayout();
    expect(loadLayout().map((w) => w.appId)).toEqual(["notes"]);
  });
});

describe("where a new window opens (2026-11-13)", () => {
  const min = { width: 400, height: 300 };

  it("opens every window maximized above the taskbar on a phone", () => {
    expect(openingPlace({ width: 390, height: 844 }, min)).toEqual({
      maximized: true,
      position: { x: 0, y: 0 },
      size: { width: 390, height: 844 - 56 },
    });
    expect(openingPlace({ width: 360, height: 800 }, min, { fill: true })?.maximized).toBe(true);
  });

  it("fills the desktop less 8 px below 1280 for a window that asks to", () => {
    expect(openingPlace({ width: 1024, height: 768 }, min, { fill: true })).toEqual({
      maximized: false,
      position: { x: 8, y: 8 },
      size: { width: 1024 - 16, height: 768 - 44 - 16 },
    });
  });

  it("leaves other windows, and every window from 1280 up, to the default place", () => {
    expect(openingPlace({ width: 1024, height: 768 }, min)).toBeNull();
    expect(openingPlace({ width: 1280, height: 800 }, min, { fill: true })).toBeNull();
  });

  it("never fills below the window's minimum size", () => {
    expect(openingPlace({ width: 700, height: 360 }, { width: 800, height: 400 }, { fill: true })?.size).toEqual({
      width: 800,
      height: 400,
    });
  });
});

describe("a touch-only screen", () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });
  const touchOnly = (on: boolean) => {
    window.matchMedia = ((query: string) => ({
      matches: on && query.includes("pointer: coarse"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  };

  it("has a 56 px taskbar at any width, and a mouse screen 44 from 600 px up", () => {
    touchOnly(true);
    expect(taskbarHeight(768)).toBe(56);
    expect(taskbarHeight(1280)).toBe(56);
    touchOnly(false);
    expect(taskbarHeight(1280)).toBe(44);
    expect(taskbarHeight(390)).toBe(56);
  });

  it("has a 48 px title bar in both looks, as a phone does, and a mouse screen 40 in Apricot and 30 in Classic", () => {
    const { innerWidth } = window;
    const looks = () =>
      ["apricot", "classic"].map((look) => {
        document.documentElement.setAttribute("data-os-theme", look);
        return titleBarHeight();
      });
    window.innerWidth = 1280;
    touchOnly(false);
    expect(looks()).toEqual([40, 30]);
    touchOnly(true);
    expect(looks()).toEqual([48, 48]);
    touchOnly(false);
    window.innerWidth = 390;
    expect(looks()).toEqual([48, 48]);
    window.innerWidth = innerWidth;
    document.documentElement.removeAttribute("data-os-theme");
  });

  it("opens every window maximized above the taskbar at any width (2026-12-11)", () => {
    const min = { width: 400, height: 300 };
    touchOnly(true);
    for (const viewport of [
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
    ]) {
      const whole = {
        maximized: true,
        position: { x: 0, y: 0 },
        size: { width: viewport.width, height: viewport.height - 56 },
      };
      expect(openingPlace(viewport, min)).toEqual(whole);
      expect(openingPlace(viewport, min, { fill: true })).toEqual(whole);
    }
    touchOnly(false);
    expect(openingPlace({ width: 768, height: 1024 }, min)).toBeNull();
  });
});

describe("a window opens where its app was last closed", () => {
  const { innerWidth, innerHeight, matchMedia } = window;
  const store = () => useWindowStore.getState();
  const screen = (width: number, height: number) => {
    window.innerWidth = width;
    window.innerHeight = height;
  };
  const open = (appId = "files", size = DEFAULT, min = MIN) => store().openWindow(appId, appId, size, min);
  const shown = (id: string) => {
    const { position, size, isMaximized, snapState } = store().windows.find((w) => w.id === id)!;
    return { position, size, isMaximized, snapState };
  };
  const floating = (x: number, y: number, width: number, height: number) => ({
    position: { x, y },
    size: { width, height },
    isMaximized: false,
    snapState: undefined,
  });
  const put = (id: string, x: number, y: number, width: number, height: number) => {
    store().updatePosition(id, { x, y });
    store().updateSize(id, { width, height });
  };
  /** Opens the app, puts its window there and closes it. */
  const closedAt = (x: number, y: number, width: number, height: number, appId = "files") => {
    const id = open(appId);
    put(id, x, y, width, height);
    store().closeWindow(id);
  };
  const reload = () => {
    store().persistLayout();
    useWindowStore.setState({ windows: [], preMaximizeStates: {}, preSnapStates: {}, nextZIndex: 1 });
    store().restoreLayout();
  };
  /** A reload of a layout that an older version wrote: nothing about where a window goes back to. */
  const reloadOlder = () => {
    store().persistLayout();
    asAnOlderVersionKeptIt();
    useWindowStore.setState({ windows: [], preMaximizeStates: {}, preSnapStates: {}, nextZIndex: 1 });
    store().restoreLayout();
  };

  beforeEach(() => {
    window.sessionStorage.clear();
    screen(1600, 1000);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = matchMedia;
    screen(innerWidth, innerHeight);
    window.sessionStorage.clear();
  });

  it("is in the middle of the desktop the first time", () => {
    expect(shown(open())).toEqual(floating(400, 178, 800, 600));
  });

  it("closed floating: the same place and size, for that app alone", () => {
    closedAt(620, 30, 960, 700);
    expect(shown(open())).toEqual(floating(620, 30, 960, 700));
    expect(shown(open("notepad"))).toEqual(floating(400, 178, 800, 600));
  });

  it("closed maximised: maximised again, and un-maximising gives the floating place from before", () => {
    const id = open();
    put(id, 620, 30, 960, 700);
    store().maximizeWindow(id);
    store().closeWindow(id);

    const again = open();
    expect(shown(again)).toEqual({ ...floating(0, 0, 1600, 956), isMaximized: true });
    store().restoreWindow(again);
    expect(shown(again)).toEqual(floating(620, 30, 960, 700));
  });

  it("closed snapped: floating where un-snapping would have put it", () => {
    const id = open();
    put(id, 620, 30, 960, 700);
    store().snapWindow(id, "left");
    store().closeWindow(id);
    expect(shown(open())).toEqual(floating(620, 30, 960, 700));
  });

  it("closed snapped out of maximised: floating at the size from before it was maximised", () => {
    const id = open();
    put(id, 620, 30, 960, 700);
    store().maximizeWindow(id);
    store().snapWindow(id, "left");
    store().closeWindow(id);
    expect(shown(open())).toEqual(floating(620, 30, 960, 700));
  });

  it("closed on a larger screen: moved in and made to fit", () => {
    screen(2560, 1440);
    closedAt(1500, 650, 1000, 700);
    screen(1280, 720);
    expect(shown(open())).toEqual(floating(280, 0, 1000, 676));
  });

  it("is never smaller than the app's minimum, not even on a screen that is", () => {
    closedAt(900, 500, 300, 200);
    screen(1000, 700);
    expect(shown(open("files", DEFAULT, { width: 640, height: 480 }))).toEqual(floating(360, 176, 640, 480));
    screen(1000, 700);
    expect(shown(open("files", DEFAULT, { width: 1200, height: 700 }))).toEqual(floating(0, 0, 1200, 700));
  });

  it("is on the screen whatever the storage holds", () => {
    const far = { position: { x: -1e9, y: 1e300 }, size: { width: 1e300, height: 1 }, maximized: false };
    localStorage.setItem("imbatranimos:window-places:v1", JSON.stringify([["files", far]]));
    expect(shown(open())).toEqual(floating(0, 756, 1600, 200));
    localStorage.setItem("imbatranimos:window-places:v1", "{rubbish");
    expect(shown(open())).toEqual(floating(400, 178, 800, 600));
  });

  it("three in a row: each 32 px down and right of the one before", () => {
    closedAt(620, 30, 700, 700);
    expect([open(), open(), open()].map((id) => shown(id).position)).toEqual([
      { x: 620, y: 30 },
      { x: 652, y: 62 },
      { x: 684, y: 94 },
    ]);
  });

  it("starts again at the top when the next step would leave the screen", () => {
    closedAt(620, 200, 700, 700);
    expect([open(), open(), open(), open()].map((id) => shown(id).position)).toEqual([
      { x: 620, y: 200 },
      { x: 652, y: 232 },
      { x: 620, y: 0 },
      { x: 652, y: 32 },
    ]);
  });

  it("goes to the top left when there is no room beside the ones at the right edge", () => {
    closedAt(900, 100, 700, 700);
    expect([open(), open(), open()].map((id) => shown(id).position)).toEqual([
      { x: 900, y: 100 },
      { x: 900, y: 0 },
      { x: 0, y: 0 },
    ]);
  });

  it("opens over another one when the window fills the screen and no place is free", () => {
    closedAt(0, 0, 1600, 956);
    expect([open(), open()].map((id) => shown(id).position)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
  });

  it("steps aside from its own app's windows on this workspace, not from others", () => {
    open("notepad");
    store().setActiveWorkspace(2);
    open("files");
    store().setActiveWorkspace(1);
    expect(shown(open("files")).position).toEqual({ x: 400, y: 178 });
  });

  it("two opened maximised are not on top of each other once both are un-maximised", () => {
    const id = open();
    put(id, 620, 30, 700, 700);
    store().maximizeWindow(id);
    store().closeWindow(id);
    const two = [open(), open()];
    for (const each of two) store().restoreWindow(each);
    expect(two.map((each) => shown(each).position)).toEqual([
      { x: 620, y: 30 },
      { x: 652, y: 62 },
    ]);
  });

  it("a phone opens it maximised, and closing it there keeps the place from a wide screen", () => {
    closedAt(620, 30, 960, 700);
    screen(390, 844);
    const id = open();
    expect(shown(id)).toEqual({ ...floating(0, 0, 390, 788), isMaximized: true });
    store().closeWindow(id);
    screen(1600, 1000);
    expect(shown(open())).toEqual(floating(620, 30, 960, 700));
  });

  it("a touch-only screen opens it maximised at any width", () => {
    closedAt(620, 30, 960, 700);
    window.matchMedia = ((query: string) => ({ matches: query.includes("pointer: coarse"), media: query })) as never;
    const id = open();
    expect(shown(id)).toEqual({ ...floating(0, 0, 1600, 944), isMaximized: true });
    store().restoreWindow(id);
    expect(shown(id)).toEqual(floating(400, 172, 800, 600));
  });

  it("a place the caller gives comes first, on top of another window too", () => {
    closedAt(620, 30, 960, 700);
    const at = () => store().openWindow("files", "files", DEFAULT, MIN, { x: 50, y: 60 });
    expect([at(), at()].map(shown)).toEqual([floating(50, 60, 800, 600), floating(50, 60, 800, 600)]);
  });

  it("a window that fills a small screen still does", () => {
    closedAt(300, 30, 640, 480, "docs");
    screen(1024, 768);
    const id = store().openWindow("docs", "Docs", DEFAULT, MIN, undefined, { fill: true });
    expect(shown(id)).toEqual(floating(8, 8, 1008, 708));
  });

  it("opens and closes with the storage blocked", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    const id = open();
    expect(shown(id)).toEqual(floating(400, 178, 800, 600));
    put(id, 620, 30, 960, 700);
    store().closeWindow(id);
    expect(store().windows).toEqual([]);
    expect(shown(open())).toEqual(floating(400, 178, 800, 600));
  });

  it("asks for no random number", () => {
    vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("a window's place is not random");
    });
    closedAt(620, 30, 960, 700);
    expect([open(), open(), open("notepad")].map((id) => shown(id).position)).toEqual([
      { x: 620, y: 30 },
      { x: 620, y: 0 },
      { x: 400, y: 178 },
    ]);
  });

  it("a close that was refused remembers nothing", () => {
    const id = open();
    put(id, 620, 30, 960, 700);
    store().registerCloseGuard(id, () => false);
    store().closeWindow(id);
    store().moveWindowToWorkspace(id, 2);
    store().setActiveWorkspace(1);
    expect(shown(open())).toEqual(floating(400, 178, 800, 600));
  });

  it("a reload gives the tab its own layout back, not the place another tab remembered", () => {
    const id = open();
    put(id, 100, 90, 500, 400);
    localStorage.setItem(
      "imbatranimos:window-places:v1",
      JSON.stringify([["files", { position: { x: 620, y: 30 }, size: { width: 960, height: 700 }, maximized: true }]]),
    );
    reload();
    expect(store().windows).toHaveLength(1);
    expect(shown(store().windows[0].id)).toEqual(floating(100, 90, 500, 400));
    expect(shown(open())).toEqual({ ...floating(0, 0, 1600, 956), isMaximized: true });
  });

  it.each(["maximised", "snapped"])(
    "closed %s after a reload of an older layout, which has no floating place: keeps the one from before",
    (how) => {
      closedAt(620, 30, 960, 700);
      const id = open();
      if (how === "maximised") store().maximizeWindow(id);
      else store().snapWindow(id, "left");
      reloadOlder();
      store().closeWindow(store().windows[0].id);
      const again = open();
      expect(shown(again).isMaximized).toBe(how === "maximised");
      if (how === "maximised") store().restoreWindow(again);
      expect(shown(again)).toEqual(floating(620, 30, 960, 700));
    },
  );

  it("closed maximised after a reload: the app's next window goes back to the window's own place", () => {
    const id = open();
    put(id, 260, 98, 760, 560);
    store().maximizeWindow(id);
    reload();
    store().closeWindow(store().windows[0].id);
    const again = open();
    store().restoreWindow(again);
    expect(shown(again)).toEqual(floating(260, 98, 760, 560));
  });

  it("closed maximised after a reload with no place from before: opens where un-maximising would have put it", () => {
    store().maximizeWindow(open());
    reloadOlder();
    store().closeWindow(store().windows[0].id);
    const again = open();
    store().restoreWindow(again);
    expect(shown(again)).toEqual(floating(200, 119, 1200, 717));
  });

  describe("with windows open when the session ends", () => {
    const PLACES = "imbatranimos:window-places:v1";
    const NOTES = ["notes", { position: { x: 7, y: 9 }, size: { width: 500, height: 400 }, maximized: false }];
    const TERMINAL = ["linux:foot", { position: { x: 40, y: 60 } }];
    const endSession = () => {
      store().rememberPlaces();
      useWindowStore.setState({ windows: [] });
    };

    it("two of one app: the one in front decides, also when it is not the last opened", () => {
      const front = open();
      put(front, 100, 50, 700, 500);
      put(open(), 620, 30, 960, 700);
      store().focusWindow(front);
      endSession();
      expect(shown(open())).toEqual(floating(100, 50, 700, 500));
    });

    it.each([
      ["a minimised one", (id: string) => store().hideWindow(id)],
      [
        "one on another workspace",
        (id: string) => {
          store().moveWindowToWorkspace(id, 2);
          store().setActiveWorkspace(1);
        },
      ],
    ])("two of one app: the one on the screen comes before %s that was raised later", (_name, away) => {
      put(open(), 100, 50, 700, 500);
      const later = open();
      put(later, 620, 30, 960, 700);
      away(later);
      endSession();
      expect(shown(open())).toEqual(floating(100, 50, 700, 500));
    });

    it("maximised: maximised again, and un-maximising gives the floating place from before", () => {
      const id = open();
      put(id, 620, 30, 960, 700);
      store().maximizeWindow(id);
      endSession();
      const again = open();
      expect(shown(again)).toEqual({ ...floating(0, 0, 1600, 956), isMaximized: true });
      store().restoreWindow(again);
      expect(shown(again)).toEqual(floating(620, 30, 960, 700));
    });

    it("snapped: floating where un-snapping would have put it", () => {
      const id = open();
      put(id, 620, 30, 960, 700);
      store().snapWindow(id, "left");
      endSession();
      expect(shown(open())).toEqual(floating(620, 30, 960, 700));
    });

    it("a Linux window: the place, and the size the app asks for", () => {
      put(open("linux:gimp"), 300, 100, 1000, 700);
      endSession();
      expect(shown(open("linux:gimp"))).toEqual(floating(300, 100, 800, 600));
    });

    it("the record of an app with no open window is the same text as before", () => {
      const before = JSON.stringify([NOTES, TERMINAL]);
      localStorage.setItem(PLACES, before);
      put(open(), 620, 30, 960, 700);
      endSession();
      expect(localStorage.getItem(PLACES)?.startsWith(before.slice(0, -1) + ",")).toBe(true);
    });

    it("a phone and a touch-only screen write nothing", () => {
      const before = JSON.stringify([NOTES]);
      localStorage.setItem(PLACES, before);
      screen(390, 844);
      open("notes");
      endSession();
      expect(localStorage.getItem(PLACES)).toBe(before);

      screen(1600, 1000);
      window.matchMedia = ((query: string) => ({ matches: query.includes("pointer: coarse"), media: query })) as never;
      open("notes");
      endSession();
      expect(localStorage.getItem(PLACES)).toBe(before);
    });
  });
});
