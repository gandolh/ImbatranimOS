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
