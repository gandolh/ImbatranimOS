import { describe, expect, it } from "vitest";
import { TypeAhead } from "./typeAhead";

const PROMPT = "\x1b]133;A\x07\x1b]7;file://vm/srv\x07\x1b]2;~\x07\x1b[?2004hme@vm:~$ \x1b]133;B\x07";
const ENTER_RUNS = "\r\n\x1b[?2004l\r\x1b]133;C\x07";
const ERASE = "\b\x1b[K";
const BACKSPACE = "\x7f";

function machine() {
  let time = 1000;
  const typeAhead = new TypeAhead(() => time);
  const wait = (ms: number) => (time += ms);
  /** Types ten letters, each answered after `ms`, and starts a fresh prompt: the link is known then. */
  const learn = (ms: number) => {
    for (const letter of "abcdefghij") {
      typeAhead.key(letter);
      wait(ms);
      typeAhead.output(letter);
    }
    typeAhead.key("\r");
    typeAhead.output(ENTER_RUNS + PROMPT);
  };
  const type = (keys: string) => [...keys].forEach((key) => typeAhead.key(key));
  return { typeAhead, wait, learn, type };
}

function slowPrompt() {
  const m = machine();
  m.typeAhead.output(PROMPT);
  m.learn(100);
  return m;
}

describe("when letters are guessed", () => {
  it("waits for ten answers, then shows letters where their median is over 30 ms", () => {
    const { typeAhead, wait } = machine();
    typeAhead.output(PROMPT);
    for (const letter of "abcdefghi") {
      typeAhead.key(letter);
      wait(100);
      expect(typeAhead.guess).toBeNull();
      typeAhead.output(letter);
    }
    typeAhead.key("j");
    typeAhead.key("k");
    wait(100);
    expect(typeAhead.guess).toBeNull();
    typeAhead.output("j");
    expect(typeAhead.guess).toEqual({ from: 0, text: "k" });
  });

  it.each([
    [30, null],
    [31, { from: 0, text: "x" }],
  ])("takes %i ms as the line between the two", (ms, shown) => {
    const { typeAhead, learn, type } = machine();
    typeAhead.output(PROMPT);
    learn(ms);
    type("x");
    expect(typeAhead.guess).toEqual(shown);
  });

  it("stays on down to 20 ms and goes off under it", () => {
    const { typeAhead, learn, type } = slowPrompt();
    learn(20);
    type("x");
    expect(typeAhead.guess).toEqual({ from: 0, text: "x" });
    typeAhead.output("x");
    learn(19);
    type("x");
    expect(typeAhead.guess).toBeNull();
  });

  it("isn't turned on by a few slow answers among fast ones", () => {
    const { typeAhead, wait, type } = machine();
    typeAhead.output(PROMPT);
    for (const [i, letter] of [..."abcdefghij"].entries()) {
      type(letter);
      wait(i < 4 ? 900 : 2);
      typeAhead.output(letter);
    }
    type("x");
    expect(typeAhead.guess).toBeNull();
  });
});

describe("what is shown", () => {
  it("shows each letter at once and takes it away as its answer comes", () => {
    const { typeAhead, type } = slowPrompt();
    type("ls");
    expect(typeAhead.guess).toEqual({ from: 0, text: "ls" });
    typeAhead.output("l");
    expect(typeAhead.guess).toEqual({ from: 0, text: "s" });
    type(" ");
    expect(typeAhead.guess).toEqual({ from: 0, text: "s " });
    typeAhead.output("s ");
    expect(typeAhead.guess).toBeNull();
  });

  it("takes a guessed letter back with Backspace, and covers one that is already there", () => {
    const { typeAhead, type } = slowPrompt();
    type("ab");
    type(BACKSPACE);
    expect(typeAhead.guess).toEqual({ from: 0, text: "a" });
    typeAhead.output(`ab${ERASE}`);
    expect(typeAhead.guess).toBeNull();
    type(BACKSPACE);
    expect(typeAhead.guess).toEqual({ from: -1, text: "" });
    type("xy");
    expect(typeAhead.guess).toEqual({ from: -1, text: "xy" });
    typeAhead.output(`${ERASE}x`);
    expect(typeAhead.guess).toEqual({ from: 0, text: "y" });
  });

  it("keeps its place while an answer is cut in the middle", () => {
    const { typeAhead, type } = slowPrompt();
    type("a");
    typeAhead.output("a");
    type(`${BACKSPACE}b`);
    expect(typeAhead.guess).toEqual({ from: -1, text: "b" });
    typeAhead.output("\b");
    expect(typeAhead.guess).toEqual({ from: 0, text: "b" });
    typeAhead.output("\x1b");
    typeAhead.output("[K");
    expect(typeAhead.guess).toEqual({ from: 0, text: "b" });
    typeAhead.output("b");
    expect(typeAhead.guess).toBeNull();
  });

  it("takes a Backspace at the start of the line for a key like any other", () => {
    const { typeAhead, type } = slowPrompt();
    type(BACKSPACE);
    type("a");
    expect(typeAhead.guess).toBeNull();
  });

  it("goes on past the right edge, where the shell sends a space and a return after the letter", () => {
    const { typeAhead, type } = slowPrompt();
    type("abc");
    typeAhead.output("a ");
    expect(typeAhead.guess).toEqual({ from: -1, text: "bc" });
    typeAhead.output("\r");
    expect(typeAhead.guess).toEqual({ from: 0, text: "bc" });
    typeAhead.output("bc");
    type("d");
    expect(typeAhead.guess).toEqual({ from: 0, text: "d" });
  });
});

describe("where nothing is guessed", () => {
  it("guesses only between the prompt's end and the command's start", () => {
    const { typeAhead, type } = slowPrompt();
    type("read -s x");
    typeAhead.output("read -s x");
    type("\r");
    type("typed before the shell answered");
    expect(typeAhead.guess).toBeNull();
    typeAhead.output(ENTER_RUNS);
    type("secret");
    expect(typeAhead.guess).toBeNull();
    typeAhead.output("\x1b]133;D;0\x07\x1b]133;A\x07me@vm:~$ ");
    type("x");
    expect(typeAhead.guess).toBeNull();
  });

  it("guesses nothing at a prompt that came while later keys were on their way: they may have started a command", () => {
    const { typeAhead, wait, type } = slowPrompt();
    type("ls\rread -s x\r");
    typeAhead.output(`ls${ENTER_RUNS}a b\r\n${PROMPT}`);
    type("secret");
    expect(typeAhead.guess).toBeNull();
    typeAhead.output(`read -s x${ENTER_RUNS}`);
    type("\r");
    typeAhead.output(PROMPT);
    type("x");
    expect(typeAhead.guess).toBeNull();
    type("\r");
    wait(2000);
    typeAhead.output(`x${ENTER_RUNS}${PROMPT}`);
    type("y");
    expect(typeAhead.guess).toEqual({ from: 0, text: "y" });
  });

  it("doesn't take the old prompts in a replayed screen for answers to keys sent while the line was down", () => {
    const { typeAhead, wait, type } = slowPrompt();
    type("read -s x\r");
    typeAhead.output(`\x1bc${PROMPT}ls${ENTER_RUNS}a b\r\n${PROMPT}`);
    type("secret");
    expect(typeAhead.guess).toBeNull();
    wait(2000);
    type("\r");
    typeAhead.output(`read -s x${ENTER_RUNS}${PROMPT}`);
    type("a");
    expect(typeAhead.guess).toEqual({ from: 0, text: "a" });
  });

  it("guesses at the prompt that a replayed screen ends with, when no key is on its way", () => {
    const { typeAhead, wait, type } = slowPrompt();
    wait(2000);
    typeAhead.output(`\x1bc${PROMPT}ls${ENTER_RUNS}a b\r\n${PROMPT}`);
    type("a");
    expect(typeAhead.guess).toEqual({ from: 0, text: "a" });
    typeAhead.output(`a\x1bc${PROMPT}ab`);
    type("c");
    expect(typeAhead.guess).toBeNull();
  });

  it("guesses again right after a program that took keys more than 2 s ago", () => {
    const { typeAhead, wait, type } = slowPrompt();
    type("python3\r");
    wait(100);
    typeAhead.output(`python3${ENTER_RUNS}>>> `);
    wait(5000);
    type("1+1");
    wait(2000);
    type("\x04");
    typeAhead.output(`\r\n${PROMPT}`);
    type("a");
    expect(typeAhead.guess).toEqual({ from: 0, text: "a" });
  });

  it("doesn't take a mark that a running program prints for a prompt", () => {
    const { typeAhead, type } = slowPrompt();
    type("\r");
    typeAhead.output(`${ENTER_RUNS}\x1b]133;B\x07Password: `);
    type("secret");
    expect(typeAhead.guess).toBeNull();
  });

  it.each([
    ["an arrow", "\x1b[D"],
    ["Tab", "\t"],
    ["Ctrl+A", "\x01"],
    ["history", "\x1b[A"],
    ["a paste", "ab"],
    ["a bracketed paste", "\x1b[200~a\x1b[201~"],
    ["a letter outside ASCII", "ă"],
  ])("ends with %s: the letters before it stay until they are answered, later ones don't show", (_name, key) => {
    const { typeAhead, type } = slowPrompt();
    type("a");
    typeAhead.key(key);
    type("b");
    expect(typeAhead.guess).toEqual({ from: 0, text: "a" });
    typeAhead.output("a");
    expect(typeAhead.guess).toBeNull();
    type("\r");
    typeAhead.output(`b\r\n${PROMPT}`);
    type("c");
    expect(typeAhead.guess).toEqual({ from: 0, text: "c" });
  });

  it("ends with a Backspace that has no letter of this line to erase", () => {
    const { typeAhead, type } = slowPrompt();
    type(`a${BACKSPACE}`);
    type(BACKSPACE);
    type("b");
    expect(typeAhead.guess).toBeNull();
  });
});

describe("when the guess is wrong", () => {
  it("takes everything away at any other answer, and stops until the next prompt", () => {
    const { typeAhead, type } = slowPrompt();
    type("abc");
    typeAhead.output("aX");
    expect(typeAhead.guess).toBeNull();
    type("d");
    typeAhead.output("bcd");
    type("e");
    expect(typeAhead.guess).toBeNull();
    type("\r");
    typeAhead.output(`e\r\n${PROMPT}`);
    type("f");
    expect(typeAhead.guess).toEqual({ from: 0, text: "f" });
  });

  it("stops when something arrives that no key asked for", () => {
    const { typeAhead, type } = slowPrompt();
    typeAhead.output("a job is done\r\n");
    type("a");
    expect(typeAhead.guess).toBeNull();
  });

  it("takes a letter away that has no answer for 2 s, and what came after it", () => {
    const { typeAhead, wait, type } = slowPrompt();
    type("a");
    wait(500);
    type("b");
    expect(typeAhead.expiresAt).toBe(1000 + 10 * 100 + 2000);
    wait(1499);
    typeAhead.expire();
    expect(typeAhead.guess).toEqual({ from: 0, text: "ab" });
    wait(1);
    typeAhead.expire();
    expect(typeAhead.guess).toBeNull();
    expect(typeAhead.expiresAt).toBeNull();
    typeAhead.output("ab");
    type("c");
    expect(typeAhead.guess).toBeNull();
  });

  it("starts again at a prompt the shell draws anew with nothing typed, as after a resize", () => {
    const { typeAhead, type } = slowPrompt();
    const redrawn = "\r\x1b[K\rme@vm:~$ \x1b]133;B\x07";
    typeAhead.output(redrawn);
    type("a");
    expect(typeAhead.guess).toEqual({ from: 0, text: "a" });
    typeAhead.output(`a${redrawn}a`);
    type("b");
    expect(typeAhead.guess).toBeNull();
  });

  it("doesn't start again at a prompt drawn anew while a letter is on its way", () => {
    const { typeAhead, type } = slowPrompt();
    type("a");
    typeAhead.output("\r\x1b[K\rme@vm:~$ \x1b]133;B\x07");
    type("b");
    expect(typeAhead.guess).toBeNull();
  });

  it("doesn't start again at a prompt drawn anew on a line that another key changed", () => {
    const { typeAhead, type } = slowPrompt();
    type("ab\x01");
    typeAhead.output("ab\b\b");
    typeAhead.output("\r\x1b[K\rme@vm:~$ \x1b]133;B\x07");
    type("c");
    expect(typeAhead.guess).toBeNull();
  });
});

describe("the shell's marks", () => {
  it("are found when they arrive in pieces, and with either ending", () => {
    for (const mark of [PROMPT, "\x1b]133;A;k=i\x1b\\$ \x1b]133;B\x1b\\"]) {
      const { typeAhead, type } = slowPrompt();
      type("\r");
      for (const byte of ENTER_RUNS + mark) typeAhead.output(byte);
      type("a");
      expect(typeAhead.guess).toEqual({ from: 0, text: "a" });
    }
  });
});

/** mulberry32: the same numbers for the same seed, on every machine. */
function numbers(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { chance: (p: number) => next() < p, below: (n: number) => Math.floor(next() * n) };
}

const COLS = 24;
const SHOWN_PROMPT = "me@vm:~$ ";

// eslint-disable-next-line no-control-regex -- one character, or one whole escape sequence, or the start of one
const PIECES = /\x1b\][^\x07]*\x07|\x1b\[\??\d*[A-Za-z@]|\x1b.*$|[^\x1b]/gs;
// eslint-disable-next-line no-control-regex -- a whole one ends in one of these
const WHOLE = /^(?:[^\x1b]|\x1b\][^\x07]*\x07|\x1b\[\??\d*[A-Za-z@])$/s;

/** What a terminal shows of the output so far: enough of one for what `Shell` sends. */
class Screen {
  readonly rows: string[][] = [[]];
  row = 0;
  col = 0;
  private cut = "";

  write(data: string) {
    const all = this.cut + data;
    this.cut = "";
    for (const [piece] of all.matchAll(PIECES)) {
      if (!WHOLE.test(piece)) this.cut = piece;
      else this.one(piece);
    }
  }

  private one(piece: string) {
    if (piece === "\r") this.col = 0;
    else if (piece === "\n") this.down();
    else if (piece === "\b") this.col = Math.max(0, Math.min(this.col, COLS) - 1);
    else if (piece === "\x1b[K") this.line().length = Math.min(this.col, this.line().length);
    else if (piece === "\x1b[A") this.row = Math.max(0, this.row - 1);
    else if (piece.startsWith("\x1b[") && piece.endsWith("C")) this.col += Number(piece.slice(2, -1));
    else if (piece === "\x1b[1@") this.line().splice(this.col, 0, " ");
    else if (piece >= " ") {
      if (this.col === COLS) {
        this.down();
        this.col = 0;
      }
      this.line()[this.col++] = piece;
    }
  }

  private down() {
    this.row += 1;
    this.rows[this.row] ??= [];
  }

  private line() {
    return (this.rows[this.row] ??= []);
  }
}

/** The far end: bash's answers to each key, as it was seen to send them. */
class Shell {
  line = "";
  at = 0;
  hidden = false;

  private readonly column = () => (SHOWN_PROMPT.length + this.line.length) % COLS;

  answer(key: string): string {
    if (this.hidden) {
      if (key !== "\r") return "";
      this.hidden = false;
      return `\x1b]133;D;0\x07${this.prompt()}`;
    }
    if (key === "\r") {
      const asks = this.line.startsWith("r");
      const ran = this.line === "" ? "" : `\x1b]133;C\x07${asks ? "" : "some output\r\n\x1b]133;D;0\x07"}`;
      this.hidden = asks;
      return `\r\n\x1b[?2004l\r${ran}${asks ? "" : this.prompt()}`;
    }
    if (key === BACKSPACE) return this.erase();
    if (key === "\x1b[D") return this.at === 0 ? "\x07" : (this.at--, "\b");
    if (this.at < this.line.length) {
      this.line = this.line.slice(0, this.at) + key + this.line.slice(this.at++);
      return `\x1b[1@${key}`;
    }
    this.line += key;
    this.at += 1;
    return this.column() === 0 ? `${key} \r` : key;
  }

  /** The prompt drawn again on its row, as a resize makes bash do. */
  redraw(): string {
    const back = "\b".repeat(this.line.length - this.at);
    return `\r\x1b[K\r${SHOWN_PROMPT}\x1b]133;B\x07${this.line}${back}`;
  }

  private prompt() {
    this.line = "";
    this.at = 0;
    return `\x1b]133;A\x07\x1b]2;~\x07\x1b[?2004h${SHOWN_PROMPT}\x1b]133;B\x07`;
  }

  private erase() {
    if (this.at === 0) return "\x07";
    const [column, middle] = [this.column(), this.at < this.line.length];
    this.line = this.line.slice(0, this.at - 1) + this.line.slice(this.at--);
    if (middle) return "\b\x1b[1P";
    if (column === 1) return "\r\x1b[K";
    return column === 0 ? `\x1b[A\x1b[${COLS - 1}C\x1b[K` : ERASE;
  }
}

/** One random session at a prompt; returns how many times something was shown. */
function session(seed: number): number {
  const { chance, below } = numbers(seed);
  const where = `the sequence with seed ${seed}`;
  let time = 0;
  let shown = 0;
  const typeAhead = new TypeAhead(() => time);
  const screen = new Screen();
  const shell = new Shell();
  const roundTrip = [5, 40, 120, 600][below(4)];
  const wire: { at: number; data: string }[] = [];
  /** The line as its keys alone make it, or null once anything but plain typing touched it. */
  let intended: string | null = null;

  const look = () => {
    const guess = typeAhead.guess;
    if (!guess) return;
    shown += 1;
    expect(guess.text, where).not.toContain("#");
    if (intended === null) return;
    const cells = screen.rows
      .slice(0, screen.row + 1)
      .flatMap((row) => Array.from({ length: COLS }, (_, i) => row[i] ?? " "));
    const cursor = screen.row * COLS + screen.col;
    for (let i = guess.from; i <= 0; i++) cells[cursor + i] = " ";
    [...guess.text].forEach((letter, i) => (cells[cursor + guess.from + i] = letter));
    const text = cells.join("").trimEnd();
    expect(text.slice(text.lastIndexOf(SHOWN_PROMPT.trimEnd())), where).toBe((SHOWN_PROMPT + intended).trimEnd());
  };
  const send = (data: string) => {
    if (data !== "") wire.push({ at: Math.max(time + roundTrip, wire.at(-1)?.at ?? 0), data });
  };
  const deliver = () => {
    while (wire[0] && wire[0].at <= time) {
      let data = wire.shift()?.data ?? "";
      while (data !== "") {
        const cut = chance(0.4) ? 1 + below(data.length) : data.length;
        screen.write(data.slice(0, cut));
        typeAhead.output(data.slice(0, cut));
        if (data.slice(0, cut).endsWith("133;B\x07") && wire.length === 0 && shell.line === "") intended = "";
        look();
        data = data.slice(cut);
      }
    }
  };
  const pass = (ms: number) => {
    for (let left = ms; left > 0; left--) {
      time += 1;
      deliver();
      typeAhead.expire();
      look();
    }
  };
  const press = (key: string) => {
    typeAhead.key(key);
    if (key === BACKSPACE && intended !== null) intended = intended === "" ? null : intended.slice(0, -1);
    else if (key.length > 1 || key < " ") intended = null;
    else if (intended !== null) intended += key;
    send(shell.answer(key));
    look();
  };

  send(shell.answer("\r"));
  pass(roundTrip + 1);
  for (let i = 0; i < 60; i++) {
    const roll = below(100);
    if (shell.hidden && roll < 80) press("#");
    else if (roll < 70) press("abcr xyz-"[below(9)]);
    else if (roll < 84) press(BACKSPACE);
    else if (roll < 90) press("\r");
    else if (roll < 93) press("\x1b[D");
    else if (roll < 96) {
      intended = null;
      if (!shell.hidden) send(shell.redraw());
    } else if (roll < 98) {
      intended = null;
      send("a job is done\r\n");
    }
    if (chance(0.8)) pass(below(150));
  }
  if (chance(0.3)) wire.length = 0;
  pass(Math.max(roundTrip, 2000) + 1);
  while (wire.length > 0) pass(roundTrip);
  expect(typeAhead.guess, where).toBeNull();
  expect(typeAhead.expiresAt, where).toBeNull();
  return shown;
}

describe("500 random sessions", () => {
  it("never shows a wrong letter on a plainly typed line, and always ends with nothing shown", () => {
    let shown = 0;
    for (let seed = 1; seed <= 500; seed++) shown += session(seed);
    expect(shown).toBeGreaterThan(10_000);
  }, 60_000);
});
