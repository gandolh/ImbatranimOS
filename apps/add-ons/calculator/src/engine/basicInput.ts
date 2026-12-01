import { evaluate, formatResult, fullPrecision } from "./evaluate";
import { DivisionByZeroError } from "./errors";

export type OpGlyph = "+" | "−" | "×" | "÷";

export type BasicToken = { kind: "num"; text: string; exact?: number } | { kind: "op"; symbol: OpGlyph };

export type BasicInputState = {
  tokens: BasicToken[];
  result: string | null;
  resultValue: number | null;
  error: string | null;
};

export const INITIAL_BASIC_STATE: BasicInputState = {
  tokens: [],
  result: null,
  resultValue: null,
  error: null,
};

function displayExpr(tokens: BasicToken[]): string {
  return tokens.map((t) => (t.kind === "num" ? t.text : t.symbol)).join("");
}

function evalExpr(tokens: BasicToken[]): string {
  return tokens
    .map((t) => (t.kind === "num" ? (t.exact !== undefined ? fullPrecision(t.exact) : t.text) : t.symbol))
    .join("");
}

export function displayString(state: BasicInputState): string {
  if (state.error) return state.error;
  if (state.tokens.length === 0) return state.result ?? "0";
  return displayExpr(state.tokens) || "0";
}

export function inputDigit(state: BasicInputState, digit: string): BasicInputState {
  if (state.error) {
    return {
      tokens: [{ kind: "num", text: digit === "." ? "0." : digit }],
      result: null,
      resultValue: null,
      error: null,
    };
  }
  const tokens = [...state.tokens];
  const last = tokens[tokens.length - 1];
  if (!last || last.kind === "op") {
    tokens.push({ kind: "num", text: digit === "." ? "0." : digit });
  } else if (digit === "." && last.text.includes(".")) {
    return state;
  } else if (last.text === "0" && digit !== ".") {
    tokens[tokens.length - 1] = { kind: "num", text: digit };
  } else {
    tokens[tokens.length - 1] = { kind: "num", text: last.text + digit };
  }
  return { tokens, result: null, resultValue: null, error: null };
}

export function inputOperator(state: BasicInputState, symbol: OpGlyph): BasicInputState {
  if (state.error) return state;
  let tokens = [...state.tokens];
  if (tokens.length === 0) {
    if (state.result === null) return state;
    tokens = [{ kind: "num", text: state.result, exact: state.resultValue ?? undefined }];
  }
  const last = tokens[tokens.length - 1];
  if (last.kind === "op") {
    tokens[tokens.length - 1] = { kind: "op", symbol };
  } else {
    tokens.push({ kind: "op", symbol });
  }
  return { tokens, result: null, resultValue: null, error: null };
}

export function toggleSign(state: BasicInputState): BasicInputState {
  if (state.error) return state;
  if (state.tokens.length === 0) {
    if (state.result === null) return state;
    const value = state.resultValue === null ? null : -state.resultValue;
    const result = state.result.startsWith("-") ? state.result.slice(1) : `-${state.result}`;
    return { tokens: [], result, resultValue: value, error: null };
  }
  const tokens = [...state.tokens];
  const last = tokens[tokens.length - 1];
  if (last.kind !== "num") return state;
  const text = last.text.startsWith("-") ? last.text.slice(1) : `-${last.text}`;
  tokens[tokens.length - 1] = { kind: "num", text };
  return { ...state, tokens };
}

export function applyPercent(state: BasicInputState): BasicInputState {
  if (state.error) return state;
  if (state.tokens.length === 0) {
    if (state.result === null) return state;
    const value = (state.resultValue ?? Number(state.result)) / 100;
    return { tokens: [], result: formatResult(value), resultValue: value, error: null };
  }
  const tokens = [...state.tokens];
  const last = tokens[tokens.length - 1];
  if (last.kind !== "num" || last.text === "" || last.text === "-") return state;
  const scaled = (last.exact ?? Number(last.text)) / 100;
  tokens[tokens.length - 1] = { kind: "num", text: formatResult(scaled), exact: scaled };
  return { ...state, tokens };
}

export function backspace(state: BasicInputState): BasicInputState {
  if (state.error) return INITIAL_BASIC_STATE;
  if (state.tokens.length === 0) return state;
  const tokens = [...state.tokens];
  const last = tokens[tokens.length - 1];
  if (last.kind === "op" || last.text.length <= 1) {
    tokens.pop();
  } else {
    tokens[tokens.length - 1] = { kind: "num", text: last.text.slice(0, -1) };
  }
  return { tokens, result: null, resultValue: null, error: null };
}

export function clearAll(): BasicInputState {
  return INITIAL_BASIC_STATE;
}

export function evaluateState(state: BasicInputState): BasicInputState {
  if (state.error || state.tokens.length === 0) return state;
  let tokens = state.tokens;
  if (tokens[tokens.length - 1].kind === "op") tokens = tokens.slice(0, -1);
  if (tokens.length === 0) return state;
  try {
    const value = evaluate(evalExpr(tokens));
    if (!Number.isFinite(value)) {
      return { tokens: [], result: null, resultValue: null, error: "Out of range" };
    }
    return { tokens: [], result: formatResult(value), resultValue: value, error: null };
  } catch (err) {
    const message = err instanceof DivisionByZeroError ? "Division by zero" : "Error";
    return { tokens: [], result: null, resultValue: null, error: message };
  }
}
