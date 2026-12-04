// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLongPress } from "./useLongPress";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const open = vi.fn();
const click = vi.fn();

function Probe({ ignoreTarget }: { ignoreTarget?: boolean }) {
  const handlers = useLongPress<HTMLDivElement>(open, { ignore: ignoreTarget ? () => true : undefined });
  return <div data-testid="el" onClick={click} {...handlers} />;
}

let container: HTMLDivElement;
let root: Root;
let el: HTMLElement;

function pointer(type: string, init: { pointerType?: string; x?: number; y?: number } = {}) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: init.x ?? 20, clientY: init.y ?? 30 });
  Object.defineProperty(e, "pointerType", { value: init.pointerType ?? "touch" });
  act(() => void el.dispatchEvent(e));
}

function mount(ignoreTarget?: boolean) {
  act(() => root.render(<Probe ignoreTarget={ignoreTarget} />));
  el = container.querySelector("[data-testid=el]")!;
}

beforeEach(() => {
  vi.useFakeTimers();
  open.mockClear();
  click.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mount();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("useLongPress", () => {
  it("opens at the touch point after 500 ms", () => {
    pointer("pointerdown");
    act(() => void vi.advanceTimersByTime(499));
    expect(open).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith({ clientX: 20, clientY: 30, target: el });
  });

  it("is cancelled by a move of more than 10 px and by lifting early", () => {
    pointer("pointerdown");
    pointer("pointermove", { x: 20, y: 41 });
    act(() => void vi.advanceTimersByTime(600));
    expect(open).not.toHaveBeenCalled();
    pointer("pointerdown");
    pointer("pointermove", { x: 25, y: 35 });
    pointer("pointerup");
    act(() => void vi.advanceTimersByTime(600));
    expect(open).not.toHaveBeenCalled();
    pointer("pointerdown");
    pointer("pointermove", { x: 25, y: 35 });
    act(() => void vi.advanceTimersByTime(600));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("is cancelled by a native contextmenu, which opens the menu once", () => {
    pointer("pointerdown");
    act(() => void vi.advanceTimersByTime(300));
    pointer("contextmenu");
    act(() => void vi.advanceTimersByTime(600));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("swallows a native contextmenu that arrives after the long press", () => {
    pointer("contextmenu", { pointerType: "mouse" });
    open.mockClear();
    pointer("pointerdown");
    act(() => void vi.advanceTimersByTime(500));
    pointer("contextmenu");
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("swallows the click that follows a long press, once", () => {
    pointer("pointerdown");
    act(() => void vi.advanceTimersByTime(500));
    pointer("pointerup");
    act(() => void el.click());
    expect(click).not.toHaveBeenCalled();
    act(() => void el.click());
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("stops swallowing 350 ms after the lift when no click came", () => {
    pointer("pointerdown");
    act(() => void vi.advanceTimersByTime(500));
    pointer("pointerup");
    act(() => void vi.advanceTimersByTime(350));
    act(() => void el.click());
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("lets the click through after a short tap", () => {
    pointer("pointerdown");
    pointer("pointerup");
    act(() => void el.click());
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("never starts from a mouse, and a mouse right-click still opens", () => {
    pointer("pointerdown", { pointerType: "mouse" });
    act(() => void vi.advanceTimersByTime(900));
    expect(open).not.toHaveBeenCalled();
    pointer("contextmenu", { pointerType: "mouse" });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("does not start on an ignored target", () => {
    mount(true);
    pointer("pointerdown");
    act(() => void vi.advanceTimersByTime(900));
    expect(open).not.toHaveBeenCalled();
  });
});
