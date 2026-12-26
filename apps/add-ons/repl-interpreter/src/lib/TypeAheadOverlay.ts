import type { IDisposable, Terminal as XTerm } from "@xterm/xterm";
import { TypeAhead } from "./typeAhead";

const latin1 = new TextDecoder("latin1");

/**
 * Draws {@link TypeAhead}'s letters over a terminal, in its font at 60%
 * strength, with the cursor after them. The terminal's own buffer never holds
 * a guess, so taking the element away leaves nothing behind. While nothing is
 * guessed there is no element.
 */
export class TypeAheadOverlay {
  private readonly term: XTerm;
  private readonly host: HTMLElement;
  private readonly now: () => number;
  private readonly typeAhead: TypeAhead;
  private readonly rendered: IDisposable;
  private element: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(term: XTerm, host: HTMLElement, now: () => number = () => performance.now()) {
    this.term = term;
    this.host = host;
    this.now = now;
    this.typeAhead = new TypeAhead(now);
    this.rendered = term.onRender(() => {
      if (this.element) this.draw();
    });
  }

  /** A key on its way to the shell. */
  key(data: string): void {
    this.typeAhead.key(data, this.term.buffer.active.type === "normal");
    this.update();
  }

  /** The shell's output, once the terminal has it: the cursor is where the output left it. */
  output(data: string | Uint8Array): void {
    this.typeAhead.output(typeof data === "string" ? data : latin1.decode(data));
    this.update();
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.rendered.dispose();
    this.element?.remove();
    this.element = null;
  }

  private update(): void {
    clearTimeout(this.timer);
    const due = this.typeAhead.expiresAt;
    if (due !== null) {
      this.timer = setTimeout(
        () => {
          this.typeAhead.expire();
          this.update();
        },
        Math.max(0, due - this.now()),
      );
    }
    this.draw();
  }

  private draw(): void {
    const guess = this.typeAhead.guess;
    const screen = this.host.querySelector<HTMLElement>(".xterm-screen");
    if (!guess || !screen) {
      this.element?.remove();
      this.element = null;
      return;
    }
    const { cols, rows, options, buffer } = this.term;
    const { baseY, cursorY, viewportY, cursorX } = buffer.active;
    const { background = "", foreground = "", cursor = "" } = options.theme ?? {};
    const faint = (color: string) => `color-mix(in srgb, ${color} 60%, ${background})`;
    const first = (baseY + cursorY - viewportY) * cols + cursorX + guess.from;
    const count = Math.max(guess.text.length, -guess.from) + 1;

    const cells: HTMLElement[] = [];
    for (let i = 0; i < count; i++) {
      const row = Math.floor((first + i) / cols);
      if (row < 0 || row >= rows) continue;
      const cell = document.createElement("span");
      cell.textContent = guess.text[i] ?? " ";
      Object.assign(cell.style, {
        position: "absolute",
        left: `${(((first + i) % cols) / cols) * 100}%`,
        top: `${(row / rows) * 100}%`,
        width: `${100 / cols}%`,
        height: `${100 / rows}%`,
        color: faint(foreground),
        background: i === guess.text.length ? faint(cursor) : background,
      });
      cells.push(cell);
    }

    this.element ??= this.makeElement(screen);
    Object.assign(this.element.style, {
      fontFamily: options.fontFamily,
      fontSize: `${options.fontSize}px`,
      lineHeight: `${screen.clientHeight / rows}px`,
    });
    this.element.replaceChildren(...cells);
  }

  private makeElement(screen: HTMLElement): HTMLElement {
    const element = document.createElement("div");
    element.dataset.typeAhead = "";
    element.setAttribute("aria-hidden", "true");
    Object.assign(element.style, {
      position: "absolute",
      inset: "0",
      zIndex: "6",
      overflow: "hidden",
      pointerEvents: "none",
      whiteSpace: "pre",
      fontKerning: "none",
    });
    screen.append(element);
    return element;
  }
}
