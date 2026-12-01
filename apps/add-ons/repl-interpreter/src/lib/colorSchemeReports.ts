import type { IDisposable, Terminal as XTerm } from "@xterm/xterm";

export type ColorMode = "dark" | "light";

const MODE = 2031;

export function colorSchemeReport(mode: ColorMode): string {
  return `\x1b[?997;${mode === "dark" ? 1 : 2}n`;
}

function names(params: (number | number[])[], mode: number): boolean {
  return params.some((p) => p === mode);
}

export type ColorSchemeReports = {
  modeChanged(): void;
  readonly enabled: boolean;
  dispose(): void;
};

export function colorSchemeReports(
  term: Pick<XTerm, "parser">,
  mode: () => ColorMode,
  send: (data: string) => void,
): ColorSchemeReports {
  let enabled = false;
  const handlers: IDisposable[] = [
    term.parser.registerCsiHandler({ prefix: "?", final: "h" }, (params) => {
      if (names(params, MODE)) enabled = true;
      return false;
    }),
    term.parser.registerCsiHandler({ prefix: "?", final: "l" }, (params) => {
      if (names(params, MODE)) enabled = false;
      return false;
    }),
    term.parser.registerCsiHandler({ prefix: "?", final: "n" }, (params) => {
      if (params.length !== 1 || params[0] !== 996) return false;
      send(colorSchemeReport(mode()));
      return true;
    }),
    term.parser.registerCsiHandler({ prefix: "?", intermediates: "$", final: "p" }, (params) => {
      if (params.length !== 1 || params[0] !== MODE) return false;
      send(`\x1b[?${MODE};${enabled ? 1 : 2}$y`);
      return true;
    }),
    term.parser.registerEscHandler({ final: "c" }, () => {
      enabled = false;
      return false;
    }),
  ];
  return {
    modeChanged() {
      if (enabled) send(colorSchemeReport(mode()));
    },
    get enabled() {
      return enabled;
    },
    dispose() {
      for (const h of handlers) h.dispose();
    },
  };
}
