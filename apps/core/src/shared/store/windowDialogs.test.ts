// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dialogFamily, taskWindows } from "./windowDialogs";
import { readWindowPlace } from "./windowPlaces";
import {
  chosenWindowId,
  focusedTaskId,
  topVisibleWindowId,
  useWindowStore,
  workspaceOccupancy,
  type OpenWindowOptions,
} from "./windowStore";
import { useAuthStore } from "../../modules/auth/store/authStore";

const store = () => useWindowStore.getState();
const win = (id: string) => store().windows.find((w) => w.id === id)!;
const SIZE = { width: 800, height: 600 };
const open = (appId: string, options?: OpenWindowOptions, size = SIZE, at?: { x: number; y: number }) =>
  store().openWindow(appId, appId, size, { width: 100, height: 80 }, at, options);
/** The windows of the workspace, back to front. */
const stack = () =>
  store()
    .getWorkspaceWindows()
    .map((w) => w.appId);

function screenIs(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
}
const { innerWidth, innerHeight } = window;

beforeEach(() => {
  useAuthStore.setState({ authenticated: true, everAuthenticated: true, locked: false });
  sessionStorage.clear();
  localStorage.clear();
  screenIs(1280, 844);
  useWindowStore.setState({
    windows: [],
    activeWorkspace: 1,
    preMaximizeStates: {},
    preSnapStates: {},
    closeGuards: {},
    showDesktopStash: {},
    nextZIndex: 1,
  });
});
afterEach(() => screenIs(innerWidth, innerHeight));

describe("a window and its dialogs, in order", () => {
  const w = (id: string, zIndex: number, parentId?: string) => ({ id, zIndex, ...(parentId ? { parentId } : {}) });
  const ids = (windows: { id: string }[]) => windows.map((x) => x.id);

  it("is the whole chain from any of its windows, each before its dialogs", () => {
    const windows = [w("overwrite", 9, "save"), w("save", 5, "app"), w("other", 7), w("app", 1)];
    for (const id of ["app", "save", "overwrite"]) {
      expect(ids(dialogFamily(windows, id))).toEqual(["app", "save", "overwrite"]);
    }
    expect(ids(dialogFamily(windows, "other"))).toEqual(["other"]);
    expect(dialogFamily(windows, "gone")).toEqual([]);
  });

  it("puts the branch it was asked about last", () => {
    const windows = [w("app", 1), w("find", 2, "app"), w("save", 3, "app"), w("overwrite", 4, "save")];
    expect(ids(dialogFamily(windows, "app"))).toEqual(["app", "find", "save", "overwrite"]);
    expect(ids(dialogFamily(windows, "find"))).toEqual(["app", "save", "overwrite", "find"]);
  });
});

describe("a dialog opens", () => {
  it("centred on its window, on top, and beside nothing", () => {
    const app = open("app", undefined, SIZE, { x: 100, y: 60 });
    const first = open("app", { parentId: app }, { width: 400, height: 200 });
    // 100 + (800 - 400) / 2 and 60 + (600 - 200) / 2
    expect(win(first).position).toEqual({ x: 300, y: 260 });
    const second = open("app", { parentId: app }, { width: 400, height: 200 });
    expect(win(second).position).toEqual({ x: 300, y: 260 });
    expect(topVisibleWindowId()).toBe(second);
  });

  it("moved as far as it takes to stay on the screen", () => {
    const app = open("app", undefined, { width: 300, height: 200 }, { x: 980, y: 0 });
    const dialog = open("app", { parentId: app }, { width: 700, height: 500 });
    // The screen's last place for it is 1280 - 700, and half of 200 - 500 is above the top.
    expect(win(dialog).position).toEqual({ x: 580, y: 0 });
  });

  it("at no remembered place", () => {
    const app = open("app", undefined, SIZE, { x: 100, y: 60 });
    const before = open("app", undefined, { width: 500, height: 400 }, { x: 5, y: 7 });
    store().closeWindow(before);
    expect(readWindowPlace("app")?.position).toEqual({ x: 5, y: 7 });
    const dialog = open("app", { parentId: app }, { width: 400, height: 200 });
    expect(win(dialog)).toMatchObject({ position: { x: 300, y: 260 }, size: { width: 400, height: 200 } });
  });

  it("at its own size on a phone when it fits, and else over the whole screen", () => {
    screenIs(390, 844);
    const app = open("app");
    expect(win(app).isMaximized).toBe(true);
    const small = open("app", { parentId: app }, { width: 300, height: 200 });
    // The desktop above the 56 px taskbar is 788 px high.
    expect(win(small)).toMatchObject({ isMaximized: false, position: { x: 45, y: 294 }, size: { width: 300 } });
    const wide = open("app", { parentId: app }, { width: 391, height: 200 });
    expect(win(wide)).toMatchObject({ isMaximized: true, size: { width: 390, height: 788 } });
  });

  it("with its window out of sight, stays with it and asks for attention", () => {
    const app = open("app");
    store().moveWindowToWorkspace(app, 2);
    store().setActiveWorkspace(1);
    const elsewhere = open("app", { parentId: app });
    expect(win(elsewhere)).toMatchObject({ workspaceId: 2, attention: true });
    expect(store().activeWorkspace).toBe(1);

    store().setActiveWorkspace(2);
    expect(win(elsewhere).attention).toBe(false);
    store().hideWindow(app);
    const hidden = open("app", { parentId: app });
    expect(win(hidden)).toMatchObject({ isVisible: false, attention: true });
  });
});

describe("a window and its dialogs act as one", () => {
  let app: string, save: string, overwrite: string, other: string;
  beforeEach(() => {
    app = open("app");
    save = open("save", { parentId: app });
    overwrite = open("overwrite", { parentId: save });
    other = open("other");
  });

  it("when any of the chain is raised", () => {
    for (const id of [app, save, overwrite]) {
      store().focusWindow(other);
      expect(stack()).toEqual(["app", "save", "overwrite", "other"]);
      store().focusWindow(id);
      expect(stack()).toEqual(["other", "app", "save", "overwrite"]);
      expect(topVisibleWindowId()).toBe(id);
    }
  });

  it("when any of it is minimised, and restored", () => {
    for (const id of [app, save, overwrite]) {
      store().hideWindow(id);
      expect([app, save, overwrite].map((w) => win(w).isVisible)).toEqual([false, false, false]);
      expect(win(other).isVisible).toBe(true);
      store().showWindow(id);
      expect([app, save, overwrite].map((w) => win(w).isVisible)).toEqual([true, true, true]);
      expect(stack()).toEqual(["other", "app", "save", "overwrite"]);
    }
  });

  it("when any of it moves to another workspace", () => {
    store().moveWindowToWorkspace(save, 3);
    expect([app, save, overwrite, other].map((w) => win(w).workspaceId)).toEqual([3, 3, 3, 1]);
    expect(stack()).toEqual(["app", "save", "overwrite"]);
  });

  it("but not when one is dragged: the window moves and its dialog stays", () => {
    const at = win(save).position;
    store().updatePosition(app, { x: 7, y: 9 });
    expect(win(save).position).toEqual(at);
  });

  it("and count as one, with one attention mark", () => {
    expect(workspaceOccupancy(store().windows)[1]).toBe(2);
    store().requestAttention(overwrite);
    expect(taskWindows(store().windows).map((w) => [w.appId, Boolean(w.attention)])).toEqual([
      ["app", true],
      ["other", false],
    ]);
    store().focusWindow(app);
    expect(store().windows.some((w) => w.attention)).toBe(false);
    expect(focusedTaskId()).toBe(app);
    store().requestAttention(overwrite);
    expect(store().windows.some((w) => w.attention)).toBe(false);
  });

  it("until the window goes: its dialogs are ordinary windows then", () => {
    store().closeWindow(app);
    expect(win(save).parentId).toBeUndefined();
    expect(win(overwrite).parentId).toBe(save);
    expect(taskWindows(store().windows).map((w) => w.appId)).toEqual(["save", "other"]);
  });

  it("and leave the desktop's next window the place of the window only", () => {
    store().focusWindow(overwrite);
    store().rememberPlaces();
    expect(readWindowPlace("app")).not.toBeNull();
    expect(readWindowPlace("save")).toBeNull();
  });
});

describe("the keyboard", () => {
  it("goes to a modal dialog when its window is pressed, also up a chain", () => {
    const app = open("app");
    const save = open("save", { parentId: app, modal: true });
    const overwrite = open("overwrite", { parentId: save, modal: true });
    const reason = open("reason", { parentId: overwrite, modal: true });
    open("other");
    for (const id of [app, save, overwrite]) {
      store().focusWindow(id);
      expect(topVisibleWindowId()).toBe(reason);
    }
    expect(stack()).toEqual(["other", "app", "save", "overwrite", "reason"]);
  });

  it("goes to the window itself beside a dialog that isn't modal, which stays above", () => {
    const app = open("app");
    const find = open("find", { parentId: app });
    store().focusWindow(app);
    expect(topVisibleWindowId()).toBe(app);
    expect(stack()).toEqual(["app", "find"]);
    store().focusWindow(find);
    expect(topVisibleWindowId()).toBe(find);
  });

  it("comes back to where it was in the family when its task is chosen", () => {
    const app = open("app");
    const find = open("find", { parentId: app });
    store().focusWindow(app);
    open("other");
    expect(chosenWindowId(app)).toBe(app);
    store().focusWindow(find);
    open("another");
    expect(chosenWindowId(app)).toBe(find);
  });

  it("goes to a dialog that turns modal while its window has it, and back when that ends", () => {
    const app = open("app");
    const ask = open("ask", { parentId: app });
    store().focusWindow(app);
    store().linkDialogs([{ id: ask, parentId: app, modal: true }]);
    expect(topVisibleWindowId()).toBe(ask);
    store().linkDialogs([{ id: ask, parentId: app, modal: false }]);
    expect(topVisibleWindowId()).toBe(app);
  });
});

describe("links that come later", () => {
  it("put a dialog above its window, and both where the front one is", () => {
    const dialog = open("dialog");
    const app = open("app");
    const other = open("other");
    store().linkDialogs([{ id: dialog, parentId: app, modal: false }]);
    expect(stack()).toEqual(["app", "dialog", "other"]);

    store().linkDialogs([{ id: dialog, parentId: undefined, modal: false }]);
    store().hideWindow(app);
    store().focusWindow(dialog);
    store().linkDialogs([{ id: dialog, parentId: app, modal: false }]);
    expect(win(app).isVisible).toBe(true);
    expect(stack()).toEqual(["other", "app", "dialog"]);
    expect(win(other).parentId).toBeUndefined();
  });

  it("leave out the one that closes a loop, of two windows and of three", () => {
    const [a, b, c] = [open("a"), open("b"), open("c")];
    const parents = () => [a, b, c].map((id) => win(id).parentId);
    store().linkDialogs([
      { id: a, parentId: b, modal: false },
      { id: b, parentId: c, modal: false },
      { id: c, parentId: a, modal: false },
    ]);
    expect(parents()).toEqual([b, c, undefined]);
    expect(stack()).toEqual(["c", "b", "a"]);
    store().linkDialogs([{ id: c, parentId: a, modal: false }]);
    expect(parents()).toEqual([b, c, undefined]);
    store().linkDialogs([{ id: a, parentId: a, modal: false }]);
    expect(parents()).toEqual([undefined, c, undefined]);
  });

  it("change nothing when they say what is so", () => {
    const app = open("app");
    const dialog = open("dialog", { parentId: app, modal: true });
    const before = store().windows;
    store().linkDialogs([
      { id: app, parentId: undefined, modal: false },
      { id: dialog, parentId: app, modal: true },
    ]);
    expect(store().windows).toBe(before);
  });
});
