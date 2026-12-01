export type ShellPhase = "unknown" | "prompt" | "input" | "running";

export type ShellState = {
  phase: ShellPhase;
  startedAt: number | null;
  lastExit: number | null;
  cwd: string | null;
};

export const INITIAL_SHELL_STATE: ShellState = { phase: "unknown", startedAt: null, lastExit: null, cwd: null };

export function applyMark(state: ShellState, payload: string, now: number): ShellState {
  const [kind, ...rest] = payload.split(";");
  switch (kind) {
    case "A":
      return { ...state, phase: "prompt", startedAt: null };
    case "B":
      return { ...state, phase: "input" };
    case "C":
      return { ...state, phase: "running", startedAt: now };
    case "D": {
      if (state.phase !== "running") return state;
      const code = Number(rest[0]);
      return { ...state, phase: "prompt", startedAt: null, lastExit: Number.isInteger(code) ? code : null };
    }
    default:
      return state;
  }
}

export function cwdFromOsc7(payload: string): string | null {
  const m = /^file:\/\/[^/]*(\/.*)$/.exec(payload);
  if (!m?.[1]) return null;
  const chars = [...m[1]];
  const encoder = new TextEncoder();
  const bytes: number[] = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i] ?? "";
    const hex = (chars[i + 1] ?? "") + (chars[i + 2] ?? "");
    if (c === "%" && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      for (const b of encoder.encode(c)) bytes.push(b);
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

export const MAX_TITLE = 120;

export function windowTitle(title: string): string {
  // eslint-disable-next-line no-control-regex -- control characters are exactly what is dropped
  const clean = title.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim();
  return clean === "" ? "Terminal" : [...clean].slice(0, MAX_TITLE).join("");
}
