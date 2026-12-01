import type { IDisposable, Terminal } from "@xterm/xterm";

export const BLINK_TIMEOUT_MS = 10_000;

type BlinkingTerminal = Pick<Terminal, "options" | "onData" | "textarea">;

type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
};

const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
};

export function blinkWhileActive(
  term: BlinkingTerminal,
  timeoutMs = BLINK_TIMEOUT_MS,
  clock: Clock = realClock,
): IDisposable {
  let last = clock.now();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const settle = () => {
    timer = undefined;
    const idle = clock.now() - last;
    if (idle < timeoutMs) {
      timer = clock.setTimeout(settle, timeoutMs - idle);
      return;
    }
    term.options.cursorBlink = false;
  };

  const wake = () => {
    last = clock.now();
    if (!term.options.cursorBlink) term.options.cursorBlink = true;
    timer ??= clock.setTimeout(settle, timeoutMs);
  };

  wake();
  const data = term.onData(wake);
  const textarea = term.textarea;
  textarea?.addEventListener("focus", wake);

  return {
    dispose() {
      data.dispose();
      textarea?.removeEventListener("focus", wake);
      if (timer !== undefined) clock.clearTimeout(timer);
      timer = undefined;
    },
  };
}
