// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileManagerIcon } from "@imbatranim/ui";
import type { AppConfig } from "../../../contract";
import { DesktopIcon } from "./DesktopIcon";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const Icon = () => null;
const onOpen = vi.fn();
const onSelect = vi.fn();
const onContextMenu = vi.fn();

let container: HTMLDivElement;
let root: Root;

function stubTouchOnly(touchOnly: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: touchOnly && query === "(hover: none) and (pointer: coarse)",
  }));
}

function render({ icon = Icon, selected = false }: { icon?: AppConfig["icon"]; selected?: boolean } = {}) {
  act(() =>
    root.render(
      <DesktopIcon
        label="Notepad"
        icon={icon}
        onOpen={onOpen}
        position={{ x: 0, y: 0 }}
        onPositionChange={() => {}}
        bounds={{ width: 400, height: 600 }}
        selected={selected}
        onSelect={onSelect}
        onContextMenu={onContextMenu}
      />,
    ),
  );
  return container.querySelector<HTMLElement>("[role=button]")!;
}

beforeEach(() => {
  vi.useFakeTimers();
  [onOpen, onSelect, onContextMenu].forEach((f) => f.mockClear());
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("DesktopIcon on a touch-only device", () => {
  it("opens on a single tap, takes pan-y and does not drag", () => {
    stubTouchOnly(true);
    const el = render();
    act(() => void el.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(el.className).toContain("touch-pan-y");
    expect(el.style.touchAction).not.toBe("none");
  });

  it("opens its menu on a long press, once, and the lift does not open the icon", () => {
    stubTouchOnly(true);
    const el = render();
    const down = new MouseEvent("pointerdown", { bubbles: true, clientX: 10, clientY: 12 });
    Object.defineProperty(down, "pointerType", { value: "touch" });
    act(() => void el.dispatchEvent(down));
    act(() => void vi.advanceTimersByTime(500));
    expect(onContextMenu).toHaveBeenCalledTimes(1);
    act(() => void el.click());
    expect(onOpen).not.toHaveBeenCalled();
  });
});

describe("DesktopIcon with a mouse", () => {
  it("selects on a click and opens on a double click", () => {
    stubTouchOnly(false);
    const el = render();
    act(() => void el.click());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    act(() => void el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(el.className).not.toContain("touch-pan-y");
  });
});

describe("DesktopIcon's tile", () => {
  it("is a pack icon drawn at the tile's full size, at rest and when selected, with the selection outside it", () => {
    stubTouchOnly(false);
    for (const selected of [false, true]) {
      const svg = render({ icon: FileManagerIcon, selected }).querySelector("svg");
      const label = selected ? "selected" : "at rest";
      expect(svg?.getAttribute("width"), label).toBe("40");
      expect(svg?.firstElementChild?.getAttribute("fill"), label).toBe(FileManagerIcon.tile);
      expect(svg?.parentElement?.className.includes("outline-primary"), label).toBe(selected);
      expect(svg?.parentElement?.className, label).not.toContain("bg-");
    }
  });
});
