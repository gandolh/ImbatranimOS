// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useWindowStore } from "../store/windowStore";
import { useShortcutStore } from "./shortcutRegistry";
import { useWindowHotkeys } from "./useWindowHotkeys";

function Host() {
  useWindowHotkeys();
  return null;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<Host />));
  useWindowStore.getState().setActiveWorkspace(1);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const press = (digit: number, mods: KeyboardEventInit) =>
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: String(digit),
        code: `Digit${digit}`,
        bubbles: true,
        cancelable: true,
        ...mods,
      }),
    );
  });

describe("workspace keys (brief 130)", () => {
  it("Ctrl+1…4 and Ctrl+Alt+1…4 both jump", () => {
    press(3, { ctrlKey: true });
    expect(useWindowStore.getState().activeWorkspace).toBe(3);
    press(2, { ctrlKey: true, altKey: true });
    expect(useWindowStore.getState().activeWorkspace).toBe(2);
  });

  it("cancels the keydown, so the browser doesn't choose a tab", () => {
    const e = new KeyboardEvent("keydown", {
      key: "4",
      code: "Digit4",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      window.dispatchEvent(e);
    });
    expect(e.defaultPrevented).toBe(true);
  });

  it("lists one row with both bindings, in the unslopped words", () => {
    const row = useShortcutStore.getState().shortcuts["workspace.jump"];
    expect(row?.keys).toBe("ctrl+1…4");
    expect(row?.alsoKeys).toEqual(["ctrl+alt+1…4"]);
    expect(row?.description).toBe("Jump to workspace 1 to 4");
    expect(useShortcutStore.getState().shortcuts["workspace.carry"]?.description).toBe(
      "Carry the focused window to workspace 1 to 4 and follow it",
    );
  });
});

describe("the way out of a full-screen window", () => {
  const { innerWidth } = window;
  const film = () => {
    const { fullScreen = false, isMaximized, snapState, isVisible } = useWindowStore.getState().windows[0]!;
    return { fullScreen, isMaximized, snapState, isVisible };
  };
  const key = (name: string, mods: KeyboardEventInit) =>
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: name, code: name, bubbles: true, ctrlKey: true, ...mods }),
      );
    });
  const arrow = (name: string) => key(name, { altKey: true, shiftKey: true });

  beforeEach(() => {
    window.innerWidth = 1600;
    useWindowStore.setState({ windows: [], nextZIndex: 1 });
    const { openWindow, setFullScreen } = useWindowStore.getState();
    setFullScreen(openWindow("linux:mpv", "Film", { width: 800, height: 600 }, { width: 200, height: 100 }), true);
  });
  afterEach(() => {
    window.innerWidth = innerWidth;
    useWindowStore.setState({ windows: [] });
  });

  it("is Mod+Enter, which maximises only the next time", () => {
    key("Enter", {});
    expect(film()).toEqual({ fullScreen: false, isMaximized: false, snapState: undefined, isVisible: true });
    key("Enter", {});
    expect(film()).toEqual({ fullScreen: false, isMaximized: true, snapState: undefined, isVisible: true });
  });

  it("is snap down, and no other snap key", () => {
    for (const name of ["ArrowLeft", "ArrowRight", "ArrowUp"]) arrow(name);
    expect(film()).toEqual({ fullScreen: true, isMaximized: false, snapState: undefined, isVisible: true });
    arrow("ArrowDown");
    expect(film()).toEqual({ fullScreen: false, isMaximized: false, snapState: undefined, isVisible: true });
  });
});
