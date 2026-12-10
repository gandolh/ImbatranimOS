import { useCallback, useReducer, useState } from "react";
import { Button, Radio, RadioGroup, cn, useTopWindowKeydown } from "@imbatranim/ui";
import {
  INITIAL_SCI_STATE,
  backspace,
  clearAll,
  displayExpr,
  evaluateState,
  insert,
  normalizeForEval,
  type SciInputState,
} from "./engine/sciInput";
import { fullPrecision, isRounded, type AngleMode } from "./engine/evaluate";
import { CalcToolbar } from "./components/CalcToolbar";
import { Tape } from "./components/Tape";
import { PHONE_FILL } from "./components/phoneFill";
import type { CalcSession } from "./hooks/useCalcSession";

type Action =
  | { type: "insert"; text: string }
  | { type: "backspace" }
  | { type: "clear" }
  | { type: "equals"; angleMode: AngleMode };

function reducer(state: SciInputState, action: Action): SciInputState {
  switch (action.type) {
    case "insert":
      return insert(state, action.text);
    case "backspace":
      return backspace(state);
    case "clear":
      return clearAll();
    case "equals":
      return evaluateState(state, action.angleMode);
  }
}

type Key = { label: string; insert: string; title?: string; wide?: boolean };

const FUNCTION_KEYS: Key[][] = [
  [
    { label: "sin", insert: "sin(" },
    { label: "cos", insert: "cos(" },
    { label: "tan", insert: "tan(" },
    { label: "ln", insert: "ln(", title: "Natural log" },
    { label: "log", insert: "log(", title: "Log base 10" },
  ],
  [
    { label: "sin⁻¹", insert: "asin(", title: "Inverse sine" },
    { label: "cos⁻¹", insert: "acos(", title: "Inverse cosine" },
    { label: "tan⁻¹", insert: "atan(", title: "Inverse tangent" },
    { label: "eˣ", insert: "exp(" },
    { label: "|x|", insert: "abs(" },
  ],
  [
    { label: "√", insert: "sqrt(", title: "Square root" },
    { label: "∛", insert: "cbrt(", title: "Cube root" },
    { label: "xʸ", insert: "^", title: "Power" },
    { label: "x!", insert: "!", title: "Factorial" },
    { label: "π", insert: "π" },
  ],
];

const PAD_KEYS: Key[][] = [
  [
    { label: "(", insert: "(" },
    { label: ")", insert: ")" },
    { label: "%", insert: "%" },
    { label: "÷", insert: "÷" },
  ],
  [
    { label: "7", insert: "7" },
    { label: "8", insert: "8" },
    { label: "9", insert: "9" },
    { label: "×", insert: "×" },
  ],
  [
    { label: "4", insert: "4" },
    { label: "5", insert: "5" },
    { label: "6", insert: "6" },
    { label: "−", insert: "−" },
  ],
  [
    { label: "1", insert: "1" },
    { label: "2", insert: "2" },
    { label: "3", insert: "3" },
    { label: "+", insert: "+" },
  ],
  [
    { label: "e", insert: "e", title: "Euler’s number" },
    { label: "0", insert: "0" },
    { label: ".", insert: "." },
  ],
];

export function ScientificPad({ windowId: _windowId, session }: { windowId: string; session: CalcSession }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_SCI_STATE);
  const [angleMode, setAngleMode] = useState<AngleMode>("deg");
  const [tapeOpen, setTapeOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const equals = useCallback(() => {
    const expression = normalizeForEval(state.expr);
    const next = evaluateState(state, angleMode);
    if (next.resultValue !== null && expression !== "") session.remember(expression, next.resultValue);
    dispatch({ type: "equals", angleMode });
  }, [angleMode, session, state]);

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key >= "0" && e.key <= "9") {
        e.preventDefault();
        dispatch({ type: "insert", text: e.key });
        return;
      }
      const direct: Record<string, string> = {
        ".": ".",
        "+": "+",
        "-": "−",
        "*": "×",
        "/": "÷",
        "^": "^",
        "(": "(",
        ")": ")",
        "%": "%",
        "!": "!",
      };
      if (direct[e.key]) {
        e.preventDefault();
        dispatch({ type: "insert", text: direct[e.key] });
        return;
      }
      switch (e.key) {
        case "Enter":
        case "=":
          e.preventDefault();
          equals();
          break;
        case "Backspace":
          e.preventDefault();
          dispatch({ type: "backspace" });
          break;
        case "Escape":
          e.preventDefault();
          dispatch({ type: "clear" });
          break;
      }
    },
    [equals],
  );
  useTopWindowKeydown(onKey);

  const display = displayExpr(state);
  const isError = Boolean(state.error);
  const shown = state.resultValue;
  const copyValue = shown === null ? "" : fullPrecision(shown);

  const copy = useCallback(() => {
    if (copyValue === "") return;
    void navigator.clipboard?.writeText(copyValue).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      },
      () => undefined,
    );
  }, [copyValue]);

  const currentValue = useCallback((): number | null => {
    if (state.resultValue !== null) return state.resultValue;
    const asNumber = Number(state.expr);
    return Number.isFinite(asNumber) && state.expr !== "" ? asNumber : null;
  }, [state.expr, state.resultValue]);

  const key =
    "font-ui border-outline-variant text-on-surface hover:bg-surface-container-high " +
    "rounded-control flex h-7 min-h-7 items-center justify-center border text-label outline-none focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset " +
    PHONE_FILL.key;

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "border-outline-variant bg-surface-container-lowest flex min-h-[36px] flex-1 flex-col items-end justify-end overflow-hidden border-b px-3 py-2",
          PHONE_FILL.display,
        )}
      >
        <span
          className={cn(
            "font-ui text-heading w-full truncate text-right font-medium tabular-nums",
            isError ? "text-error" : "text-on-surface",
          )}
          title={shown !== null && isRounded(shown) ? `Exactly ${copyValue}` : display}
        >
          {display}
        </span>
        {shown !== null && isRounded(shown) && (
          <span className="text-on-surface-variant font-ui text-label">rounded · {copyValue}</span>
        )}
      </div>

      <CalcToolbar
        memory={session.memory}
        onMemoryClear={session.clearMemory}
        onMemoryRecall={() => {
          if (session.memory !== null) dispatch({ type: "insert", text: String(session.memory) });
        }}
        onMemoryAdd={() => {
          const value = currentValue();
          if (value !== null) session.addToMemory(value);
        }}
        onMemorySubtract={() => {
          const value = currentValue();
          if (value !== null) session.subtractFromMemory(value);
        }}
        tapeOpen={tapeOpen}
        onToggleTape={() => setTapeOpen((open) => !open)}
        onCopy={copy}
        copied={copied}
        copyTitle={copyValue}
        copyEnabled={copyValue !== ""}
      />

      {tapeOpen && (
        <Tape
          entries={session.tape}
          onClear={session.clearTape}
          onReuse={(value) => dispatch({ type: "insert", text: String(value) })}
        />
      )}

      <div className={cn("bg-surface-container-low flex flex-none flex-col gap-1 p-2", PHONE_FILL.rows1)}>
        <div className={cn("flex items-center gap-1 max-[600px]:items-stretch", PHONE_FILL.rows1)}>
          <RadioGroup<AngleMode>
            aria-label="Angle mode"
            value={angleMode}
            onValueChange={setAngleMode}
            className="contents"
          >
            {(["deg", "rad"] as const).map((mode) => (
              <Radio
                key={mode}
                value={mode}
                className={({ checked }) =>
                  cn(
                    "focus-visible:ring-primary font-ui border-outline-variant rounded-control text-label flex h-6 min-h-6 flex-1 items-center justify-center border font-semibold uppercase focus-visible:ring-2 focus-visible:ring-inset",
                    PHONE_FILL.key,
                    checked
                      ? "bg-primary-container text-on-primary-container border-primary"
                      : "text-on-surface hover:bg-surface-container-high",
                  )
                }
              >
                {mode}
              </Radio>
            ))}
          </RadioGroup>
          <button
            type="button"
            onClick={() => dispatch({ type: "clear" })}
            className={cn(
              "rounded-control font-ui border-outline-variant text-on-surface hover:bg-surface-container-high focus-visible:ring-primary text-label h-6 min-h-6 flex-1 border font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset",
              PHONE_FILL.key,
            )}
          >
            C
          </button>
          <button
            type="button"
            aria-label="Backspace"
            title="Backspace"
            onClick={() => dispatch({ type: "backspace" })}
            className={cn(
              "rounded-control font-ui border-outline-variant text-on-surface hover:bg-surface-container-high focus-visible:ring-primary text-label h-6 min-h-6 flex-1 border outline-none focus-visible:ring-2 focus-visible:ring-inset",
              PHONE_FILL.key,
            )}
          >
            ⌫
          </button>
        </div>

        {FUNCTION_KEYS.map((row) => (
          <div key={row[0].label} className={cn("grid grid-cols-5 gap-1", PHONE_FILL.rows1)}>
            {row.map((k) => (
              <button
                key={k.label}
                type="button"
                title={k.title ?? k.label}
                onClick={() => dispatch({ type: "insert", text: k.insert })}
                className={key}
              >
                {k.label}
              </button>
            ))}
          </div>
        ))}

        {PAD_KEYS.map((row) => (
          <div key={row[0].label} className={cn("grid grid-cols-4 gap-1", PHONE_FILL.rows1)}>
            {row.map((k) => (
              <Button
                key={k.label}
                className="w-full"
                title={k.title}
                onClick={() => dispatch({ type: "insert", text: k.insert })}
              >
                {k.label}
              </Button>
            ))}
            {row.length === 3 && (
              <Button variant="primary" className="w-full" onClick={equals}>
                =
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
