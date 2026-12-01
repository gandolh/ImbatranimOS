import { evaluate, formatResult, type AngleMode } from "./evaluate";
import { DivisionByZeroError } from "./errors";

export type SciInputState = {
  expr: string;
  result: string | null;
  resultValue: number | null;
  error: string | null;
};

export const INITIAL_SCI_STATE: SciInputState = {
  expr: "",
  result: null,
  resultValue: null,
  error: null,
};

const OPERATORS = ["+", "−", "×", "÷", "^"];

function appendOperator(expr: string, op: string): string {
  const last = expr.at(-1);
  if (last !== undefined && OPERATORS.includes(last)) return expr.slice(0, -1) + op;
  return expr + op;
}

export function displayExpr(state: SciInputState): string {
  if (state.error) return state.error;
  if (state.expr === "") return state.result ?? "0";
  return state.expr;
}

export function insert(state: SciInputState, text: string): SciInputState {
  const isOperator = OPERATORS.includes(text);
  let expr = state.expr;

  if (state.error) {
    if (isOperator) return state;
    return { expr: text, result: null, resultValue: null, error: null };
  }

  if (expr === "" && state.result !== null) {
    if (isOperator) expr = state.resultValue !== null ? String(state.resultValue) : state.result;
    else expr = "";
  }

  return {
    expr: isOperator ? appendOperator(expr, text) : expr + text,
    result: null,
    resultValue: null,
    error: null,
  };
}

export function backspace(state: SciInputState): SciInputState {
  if (state.error) return INITIAL_SCI_STATE;
  if (state.expr === "") return state;
  const match = /(sin|cos|tan|asin|acos|atan|sqrt|cbrt|log|ln|abs|exp)\($/.exec(state.expr);
  const drop = match ? match[0].length : 1;
  return { ...state, expr: state.expr.slice(0, -drop), result: null, resultValue: null };
}

export function clearAll(): SciInputState {
  return INITIAL_SCI_STATE;
}

export function openParens(expr: string): number {
  let depth = 0;
  for (const ch of expr) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
  }
  return depth;
}

export function normalizeForEval(expr: string): string {
  let out = expr.trimEnd();
  while (out.length > 0 && OPERATORS.includes(out.at(-1) as string)) out = out.slice(0, -1);
  return out + ")".repeat(openParens(out));
}

export function evaluateState(state: SciInputState, angleMode: AngleMode): SciInputState {
  if (state.error || state.expr === "") return state;
  const expr = normalizeForEval(state.expr);
  if (expr === "") return state;
  try {
    const value = evaluate(expr, angleMode);
    if (!Number.isFinite(value)) {
      return { expr: "", result: null, resultValue: null, error: "Out of range" };
    }
    return { expr: "", result: formatResult(value), resultValue: value, error: null };
  } catch (err) {
    const message =
      err instanceof DivisionByZeroError
        ? "Division by zero"
        : err instanceof Error && err.message.length < 40
          ? err.message
          : "Error";
    return { expr: "", result: null, resultValue: null, error: message };
  }
}
