// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadLayout, useWindowStore } from "./windowStore";

const KEY = "imbatranimos:window-layout";
const { innerWidth, innerHeight } = window;

const kept = (appId: string, more: object = {}) => ({
  appId,
  title: appId,
  workspaceId: 1,
  position: { x: 300, y: 120 },
  size: { width: 640, height: 500 },
  isMaximized: false,
  isVisible: true,
  zIndex: 4,
  ...more,
});
const keep = (layout: unknown) => sessionStorage.setItem(KEY, JSON.stringify(layout));
/** The windows after a reload of a tab that kept `layout`: app, place, size. */
const reloaded = (layout: unknown) => {
  keep(layout);
  useWindowStore.getState().restoreLayout();
  return useWindowStore
    .getState()
    .windows.map((w) => [w.appId, w.position.x, w.position.y, w.size.width, w.size.height]);
};

beforeEach(() => {
  sessionStorage.clear();
  window.innerWidth = 1600;
  window.innerHeight = 1000;
  useWindowStore.setState({ windows: [], activeWorkspace: 1, preMaximizeStates: {}, preSnapStates: {}, nextZIndex: 1 });
});
afterEach(() => {
  sessionStorage.clear();
  window.innerWidth = innerWidth;
  window.innerHeight = innerHeight;
});

describe("a damaged record in the tab's layout", () => {
  it.each([
    ["null", null],
    ["a record without an app", { title: "Notepad", position: { x: 0, y: 0 }, size: { width: 400, height: 300 } }],
    ["a record whose app is a number", kept("x", { appId: 7 })],
    ["a word", "notepad"],
  ])("%s costs that window alone", (_name, damaged) => {
    expect(reloaded([kept("files"), damaged, kept("calculator", { position: { x: 40, y: 60 } })])).toEqual([
      ["files", 300, 120, 640, 500],
      ["calculator", 40, 60, 640, 500],
    ]);
  });

  it("a word for a size gives that window the place of one without a place, and leaves the others", () => {
    const damaged = kept("notepad", { size: "large" });
    expect(reloaded([kept("files"), damaged, kept("calculator")])).toEqual([
      ["files", 300, 120, 640, 500],
      ["notepad", 0, 0, 800, 600],
      ["calculator", 300, 120, 640, 500],
    ]);
  });

  it("a half that doesn't exist is left out, and the window floats at its place", () => {
    expect(reloaded([kept("files", { snapState: "middle" }), kept("notepad", { snapState: "constructor" })])).toEqual([
      ["files", 300, 120, 640, 500],
      ["notepad", 300, 120, 640, 500],
    ]);
    useWindowStore.getState().reflowToViewport();
    const [files, notepad] = useWindowStore.getState().windows;
    expect([files.snapState, notepad.snapState]).toEqual([undefined, undefined]);
    expect([files.position, files.size]).toEqual([
      { x: 300, y: 120 },
      { width: 640, height: 500 },
    ]);
  });

  it.each([
    ["a word", "large"],
    ["without a size", { position: { x: 1, y: 2 } }],
    ["a size that is no number", { position: { x: 1, y: 2 }, size: { width: "wide", height: 300 } }],
  ])("a place from before that is %s is dropped, and the window stays", (_name, floating) => {
    expect(reloaded([kept("files", { isMaximized: true, floating })])).toEqual([["files", 300, 120, 640, 500]]);
    expect(useWindowStore.getState().preMaximizeStates).toEqual({});
    expect(loadLayout()[0].floating).toBeUndefined();
  });

  it("of its places on other screens, a damaged one is left out and a half that doesn't exist too", () => {
    const place = { position: { x: 10, y: 20 }, size: { width: 500, height: 400 }, isMaximized: false };
    keep([
      kept("files", {
        elsewhere: {
          "1280x800": place,
          "800x600": null,
          "1920x1080": { ...place, snapState: "middle", floating: "large" },
        },
      }),
      kept("notepad", { elsewhere: { "800x600": "none" } }),
    ]);
    const [files, notepad] = loadLayout();
    expect(files.elsewhere).toEqual({ "1280x800": place, "1920x1080": place });
    expect(notepad.elsewhere).toBeUndefined();
  });
});

describe("a good layout", () => {
  const good = [
    kept("files", { snapState: "tl", savedState: "folder", fullScreen: true, isVisible: false }),
    kept("linux:foot", { linux: { session: "s", toplevel: 3 }, isMaximized: true, workspaceId: 3, zIndex: 9 }),
    kept("notepad", {
      elsewhere: { "1280x800": { position: { x: 1, y: 2 }, size: { width: 300, height: 200 }, isMaximized: false } },
    }),
    kept("calculator", { writtenByALaterVersion: { a: [1, 2] } }),
  ];

  it("is read as it was written, with a field this version doesn't know, and stays as it is in the storage", () => {
    keep(good);
    expect(JSON.stringify(loadLayout())).toBe(JSON.stringify(good));
    expect(sessionStorage.getItem(KEY)).toBe(JSON.stringify(good));
  });
});
