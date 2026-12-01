import { DivisionByZeroError } from "./errors";

export type OperatorSymbol = "+" | "-" | "*" | "/" | "^";

export type FunctionName =
  "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "log" | "ln" | "sqrt" | "cbrt" | "abs" | "exp";

export type Token =
  | { type: "number"; value: number }
  | { type: "operator"; value: OperatorSymbol }
  | { type: "function"; value: FunctionName }
  | { type: "postfix"; value: "!" }
  | { type: "unary"; value: "-" }
  | { type: "lparen" }
  | { type: "rparen" };

export type AngleMode = "deg" | "rad";

const OPERATOR_ALIASES: Record<string, OperatorSymbol> = {
  "+": "+",
  "-": "-",
  "−": "-",
  "*": "*",
  "×": "*",
  "/": "/",
  "÷": "/",
  "^": "^",
};

const PRECEDENCE: Record<OperatorSymbol, number> = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2,
  "^": 4,
};

const RIGHT_ASSOCIATIVE: Partial<Record<OperatorSymbol, boolean>> = { "^": true };

const CONSTANTS: Record<string, number> = {
  π: Math.PI,
  pi: Math.PI,
  e: Math.E,
  τ: Math.PI * 2,
};

const FUNCTION_NAMES: FunctionName[] = [
  "asin",
  "acos",
  "atan",
  "sqrt",
  "cbrt",
  "sin",
  "cos",
  "tan",
  "log",
  "exp",
  "abs",
  "ln",
];

function isDigit(c: string | undefined): boolean {
  return c !== undefined && c >= "0" && c <= "9";
}

function isMinusLike(c: string | undefined): boolean {
  return c === "-" || c === "−";
}

function readNumber(expr: string, start: number): { value: number; end: number } {
  let i = start;
  const signed = isMinusLike(expr[i]);
  if (signed) i++;
  const digitsStart = i;
  let sawDot = false;
  while (i < expr.length && (isDigit(expr[i]) || (expr[i] === "." && !sawDot))) {
    if (expr[i] === ".") sawDot = true;
    i++;
  }
  if (i === digitsStart) {
    throw new Error(`Expected a number at position ${start}`);
  }
  let value = Number(expr.slice(digitsStart, i));
  if (signed) value = -value;
  while (expr[i] === "%") {
    value /= 100;
    i++;
  }
  return { value, end: i };
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) {
    throw new Error("Factorial needs a whole number that is not negative");
  }
  if (n > 170) throw new Error("Factorial is too large");
  let out = 1;
  for (let i = 2; i <= n; i++) out *= i;
  return out;
}

export function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (ch === " ") {
      i++;
      continue;
    }

    const previous = tokens[tokens.length - 1];
    const atExpressionStart = tokens.length === 0;
    const afterOperator = previous?.type === "operator";
    const afterLparen = previous?.type === "lparen";
    const afterUnary = previous?.type === "unary";
    const unaryPosition = atExpressionStart || afterOperator || afterLparen || afterUnary;

    const signedNumber = isMinusLike(ch) && unaryPosition && (isDigit(expr[i + 1]) || expr[i + 1] === ".");

    if (isDigit(ch) || ch === "." || signedNumber) {
      const { value, end } = readNumber(expr, i);
      tokens.push({ type: "number", value });
      i = end;
      continue;
    }

    if (isMinusLike(ch) && unaryPosition) {
      tokens.push({ type: "unary", value: "-" });
      i++;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }

    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }

    if (ch === "!") {
      const previous2 = tokens[tokens.length - 1];
      if (!previous2 || (previous2.type !== "number" && previous2.type !== "rparen" && previous2.type !== "postfix")) {
        throw new Error("Nothing to take the factorial of");
      }
      tokens.push({ type: "postfix", value: "!" });
      i++;
      continue;
    }

    const fn = FUNCTION_NAMES.find((name) => expr.startsWith(name, i));
    if (fn) {
      tokens.push({ type: "function", value: fn });
      i += fn.length;
      continue;
    }

    const constant = Object.keys(CONSTANTS).find((name) => expr.startsWith(name, i));
    if (constant) {
      tokens.push({ type: "number", value: CONSTANTS[constant] });
      i += constant.length;
      continue;
    }

    const op = OPERATOR_ALIASES[ch];
    if (op) {
      tokens.push({ type: "operator", value: op });
      i++;
      continue;
    }

    throw new Error(`Unexpected character '${ch}' at position ${i}`);
  }

  return tokens;
}

export function toRPN(tokens: Token[]): Token[] {
  const output: Token[] = [];
  const stack: Token[] = [];

  for (const token of tokens) {
    if (token.type === "number" || token.type === "postfix") {
      output.push(token);
      continue;
    }
    if (token.type === "function" || token.type === "lparen") {
      stack.push(token);
      continue;
    }
    if (token.type === "rparen") {
      let matched = false;
      while (stack.length > 0) {
        const top = stack.pop() as Token;
        if (top.type === "lparen") {
          matched = true;
          break;
        }
        output.push(top);
      }
      if (!matched) throw new Error("Unbalanced parentheses");
      if (stack[stack.length - 1]?.type === "function") output.push(stack.pop() as Token);
      continue;
    }

    if (token.type === "unary") {
      stack.push(token);
      continue;
    }

    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top.type === "unary") {
        output.push(stack.pop() as Token);
        continue;
      }
      if (top.type !== "operator") break;
      const higher = PRECEDENCE[top.value] > PRECEDENCE[token.value];
      const equalAndLeft = PRECEDENCE[top.value] === PRECEDENCE[token.value] && !RIGHT_ASSOCIATIVE[token.value];
      if (!higher && !equalAndLeft) break;
      output.push(stack.pop() as Token);
    }
    stack.push(token);
  }

  while (stack.length > 0) {
    const top = stack.pop() as Token;
    if (top.type === "lparen") throw new Error("Unbalanced parentheses");
    output.push(top);
  }
  return output;
}

const DEGREES_PER_RADIAN = 180 / Math.PI;

function applyFunction(name: FunctionName, x: number, angleMode: AngleMode): number {
  const toRadians = (value: number) => (angleMode === "deg" ? value / DEGREES_PER_RADIAN : value);
  const fromRadians = (value: number) => (angleMode === "deg" ? value * DEGREES_PER_RADIAN : value);
  switch (name) {
    case "sin":
      return Math.sin(toRadians(x));
    case "cos":
      return Math.cos(toRadians(x));
    case "tan":
      return Math.tan(toRadians(x));
    case "asin":
      if (x < -1 || x > 1) throw new Error("asin needs a value between -1 and 1");
      return fromRadians(Math.asin(x));
    case "acos":
      if (x < -1 || x > 1) throw new Error("acos needs a value between -1 and 1");
      return fromRadians(Math.acos(x));
    case "atan":
      return fromRadians(Math.atan(x));
    case "log":
      if (x <= 0) throw new Error("log needs a value above zero");
      return Math.log10(x);
    case "ln":
      if (x <= 0) throw new Error("ln needs a value above zero");
      return Math.log(x);
    case "sqrt":
      if (x < 0) throw new Error("sqrt needs a value that is not negative");
      return Math.sqrt(x);
    case "cbrt":
      return Math.cbrt(x);
    case "abs":
      return Math.abs(x);
    case "exp":
      return Math.exp(x);
  }
}

export function evaluateRPN(rpn: Token[], angleMode: AngleMode = "rad"): number {
  const stack: number[] = [];
  for (const token of rpn) {
    if (token.type === "number") {
      stack.push(token.value);
      continue;
    }
    if (token.type === "function") {
      const x = stack.pop();
      if (x === undefined) throw new Error("Malformed expression");
      stack.push(applyFunction(token.value, x, angleMode));
      continue;
    }
    if (token.type === "postfix") {
      const x = stack.pop();
      if (x === undefined) throw new Error("Nothing to take the factorial of");
      stack.push(factorial(x));
      continue;
    }
    if (token.type === "unary") {
      const x = stack.pop();
      if (x === undefined) throw new Error("Malformed expression");
      stack.push(-x);
      continue;
    }
    if (token.type !== "operator") throw new Error("Malformed expression");

    const b = stack.pop();
    const a = stack.pop();
    if (a === undefined || b === undefined) {
      throw new Error("Malformed expression");
    }
    switch (token.value) {
      case "+":
        stack.push(a + b);
        break;
      case "-":
        stack.push(a - b);
        break;
      case "*":
        stack.push(a * b);
        break;
      case "/":
        if (b === 0) throw new DivisionByZeroError();
        stack.push(a / b);
        break;
      case "^":
        stack.push(a ** b);
        break;
    }
  }
  if (stack.length !== 1) throw new Error("Malformed expression");
  return stack[0];
}

export function evaluate(expr: string, angleMode: AngleMode = "rad"): number {
  const tokens = tokenize(expr);
  if (tokens.length === 0) return 0;
  return evaluateRPN(toRPN(tokens), angleMode);
}

const DISPLAY_PRECISION = 12;

export function formatResult(n: number): string {
  if (!Number.isFinite(n)) return "Error";
  if (n === 0) return "0";
  return Number(n.toPrecision(DISPLAY_PRECISION)).toString();
}

export function fullPrecision(n: number): string {
  return Number.isFinite(n) ? n.toString() : "Error";
}

export function isRounded(n: number): boolean {
  return Number.isFinite(n) && formatResult(n) !== fullPrecision(n);
}
