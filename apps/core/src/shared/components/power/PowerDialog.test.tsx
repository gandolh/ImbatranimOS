// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { localSignOut } = vi.hoisted(() => ({ localSignOut: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../modules/auth/api/authApi", () => ({ localSignOut }));

import { useAuthStore } from "../../../modules/auth/store/authStore";
import { useWindowStore } from "../../store/windowStore";
import { useShortcutStore } from "../../hooks/shortcutRegistry";
import { PowerDialog } from "./PowerDialog";

let container: HTMLDivElement;
let root: Root;
const reload = vi.fn();

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<PowerDialog />));
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });
  useAuthStore.setState({ locked: false });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 50)));
const press = (init: KeyboardEventInit) =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  });
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (label: string) =>
  [...(dialog()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find((b) => b.textContent === label);

describe("the power menu", () => {
  it("opens on Ctrl+Alt+End, titled Power, with the foot band's two actions and Cancel", async () => {
    press({ key: "End", code: "End", ctrlKey: true, altKey: true });
    await settle();
    expect(dialog()?.textContent).toContain("Power");
    expect([...dialog()!.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "×",
      "Cover screen",
      "Log off",
      "Cancel",
    ]);
  });

  it("opens on Ctrl+Alt+Delete and on a power key's code, where a system passes them on", async () => {
    press({ key: "Delete", code: "Delete", ctrlKey: true, altKey: true });
    await settle();
    expect(dialog()).not.toBeNull();
    act(() => button("Cancel")!.click());
    await settle();
    expect(dialog()).toBeNull();

    press({ key: "Unidentified", code: "Power" });
    await settle();
    expect(dialog()).not.toBeNull();
  });

  it("is in the shortcut list with all three keys and the power button's note", () => {
    const row = useShortcutStore.getState().shortcuts["power.open"];
    expect(row?.keys).toBe("ctrl+alt+end");
    expect(row?.alsoKeys).toEqual(["ctrl+alt+delete", "power"]);
    expect(row?.note).toMatch(/power button itself never reaches a page/);
  });

  it("Cover screen covers the screen, as Start's does", async () => {
    press({ key: "End", code: "End", ctrlKey: true, altKey: true });
    await settle();
    act(() => button("Cover screen")!.click());
    await settle();
    expect(useAuthStore.getState().locked).toBe(true);
    expect(dialog()).toBeNull();
  });

  it("Log off closes the windows, signs out and reloads, as Start's does", async () => {
    useWindowStore.setState({ windows: [{ id: "w1" } as never] });
    press({ key: "End", code: "End", ctrlKey: true, altKey: true });
    await settle();
    await act(async () => {
      button("Log off")!.click();
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(useWindowStore.getState().windows).toEqual([]);
    expect(localSignOut).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
