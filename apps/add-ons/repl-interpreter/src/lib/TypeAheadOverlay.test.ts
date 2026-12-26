// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Terminal as XTerm } from "@xterm/xterm";
import { TypeAheadOverlay } from "./TypeAheadOverlay";

const PROMPT = "\x1b]133;A\x07$ \x1b]133;B\x07";

function fakeTerm() {
  let render = () => undefined as void;
  const active = { type: "normal", baseY: 40, cursorY: 2, viewportY: 40, cursorX: 5 };
  const term = {
    cols: 20,
    rows: 4,
    options: {
      fontFamily: "Menlo",
      fontSize: 14,
      theme: { background: "#111111", foreground: "#eeeeee", cursor: "#ff0000" },
    },
    buffer: { active },
    onRender: (listener: () => void) => {
      render = listener;
      return { dispose: () => (render = () => undefined) };
    },
  };
  return { term: term as unknown as XTerm, active, render: () => render() };
}

let time = 0;
let host: HTMLElement;
let fake: ReturnType<typeof fakeTerm>;
let overlay: TypeAheadOverlay;
const element = () => host.querySelector<HTMLElement>("[data-type-ahead]");
const cells = () =>
  [...(element()?.children ?? [])].map((cell) => {
    const { left, top } = (cell as HTMLElement).style;
    return [cell.textContent, Math.round(parseFloat(left) / 5), Math.round(parseFloat(top) / 25)];
  });

/** Ten letters with their answers after `ms`, then a new prompt. */
function learn(ms: number) {
  for (const letter of "abcdefghij") {
    overlay.key(letter);
    time += ms;
    overlay.output(letter);
  }
  overlay.key("\r");
  overlay.output(`\r\n${PROMPT}`);
}

beforeEach(() => {
  vi.useFakeTimers();
  time = 0;
  host = document.createElement("div");
  const screen = document.createElement("div");
  screen.className = "xterm-screen";
  host.append(screen);
  fake = fakeTerm();
  overlay = new TypeAheadOverlay(fake.term, host, () => time);
  overlay.output(PROMPT);
});
afterEach(() => {
  overlay.dispose();
  vi.useRealTimers();
});

describe("the guess over the terminal", () => {
  it("makes no element on a fast link", () => {
    const made = vi.spyOn(document, "createElement");
    learn(5);
    overlay.key("x");
    expect(made).not.toHaveBeenCalled();
    expect(element()).toBeNull();
    made.mockRestore();
  });

  it("draws the letters at the cursor, faint, with the cursor after them, and leaves nothing behind", () => {
    learn(100);
    overlay.key("l");
    overlay.key("s");
    expect(cells()).toEqual([
      ["l", 5, 2],
      ["s", 6, 2],
      [" ", 7, 2],
    ]);
    const [letter, , cursor] = [...(element()?.children ?? [])] as HTMLElement[];
    expect(letter?.style.color).toContain("60%");
    expect(letter?.style.background).toBe("rgb(17, 17, 17)");
    expect(cursor?.style.background).toContain("60%");
    expect(element()?.style.fontFamily).toBe("Menlo");
    expect(element()?.style.fontSize).toBe("14px");
    expect(element()?.getAttribute("aria-hidden")).toBe("true");
    expect(element()?.style.pointerEvents).toBe("none");

    fake.active.cursorX = 7;
    overlay.output(new TextEncoder().encode("ls"));
    expect(element()).toBeNull();
    expect(host.querySelector(".xterm-screen")?.childElementCount).toBe(0);
  });

  it("covers a letter that Backspace took, up to the terminal's own cursor", () => {
    learn(100);
    overlay.key("a");
    fake.active.cursorX = 6;
    overlay.output("a");
    overlay.key("\x7f");
    expect(cells()).toEqual([
      [" ", 5, 2],
      [" ", 6, 2],
    ]);
    const [cursor, old] = [...(element()?.children ?? [])] as HTMLElement[];
    expect(cursor?.style.background).toContain("60%");
    expect(old?.style.background).toBe("rgb(17, 17, 17)");
  });

  it("goes on to the next row at the right edge, and draws nothing under the last row", () => {
    learn(100);
    Object.assign(fake.active, { cursorX: 19, cursorY: 2 });
    overlay.key("a");
    overlay.key("b");
    expect(cells()).toEqual([
      ["a", 19, 2],
      ["b", 0, 3],
      [" ", 1, 3],
    ]);
    fake.active.cursorY = 3;
    fake.render();
    expect(cells()).toEqual([["a", 19, 3]]);
  });

  it("follows the terminal when it draws again elsewhere", () => {
    learn(100);
    overlay.key("a");
    fake.active.viewportY = 39;
    fake.render();
    expect(cells()[0]).toEqual(["a", 5, 3]);
  });

  it("guesses nothing on the alternate screen", () => {
    learn(100);
    fake.active.type = "alternate";
    overlay.key("a");
    fake.active.type = "normal";
    overlay.key("b");
    expect(element()).toBeNull();
  });

  it("goes by itself when no answer comes for 2 s", () => {
    learn(100);
    overlay.key("a");
    time += 1999;
    vi.advanceTimersByTime(1999);
    expect(element()).not.toBeNull();
    time += 1;
    vi.advanceTimersByTime(1);
    expect(element()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes with the terminal", () => {
    learn(100);
    overlay.key("a");
    overlay.dispose();
    expect(element()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});
