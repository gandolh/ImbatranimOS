const SAMPLES = 10;
const SHOW_ABOVE_MS = 30;
const HIDE_UNDER_MS = 20;
const ANSWER_LIMIT_MS = 2000;

const BACKSPACE = "\x7f";
const PLAIN_KEY = /^[ -~]$/;
const ERASED = "\b\x1b[K";
const RIGHT_EDGE = " \r";
/** Enter, Ctrl+C and Ctrl+D: the keys a new prompt can be the answer to. */
const BRINGS_PROMPT = "\r\n\x03\x04";
/** What a replayed screen starts with. The prompts in it are old: none is the answer to a key sent since. */
const RESET = "\x1bc";

// eslint-disable-next-line no-control-regex -- the shell's marks are escape sequences
const MARK = /\x1b\]133;([ABC])[^\x07\x1b]*(?:\x07|\x1b\\)/;
// eslint-disable-next-line no-control-regex -- the start of one, at the end of what arrived
const CUT_MARK = /\x1b(?:\](?:1(?:3(?:3(?:;[^\x07\x1b]{0,64}\x1b?)?)?)?)?)?$/;

/** A key the shell hasn't answered: a letter, or null for a Backspace. */
type Asked = { letter: string | null; at: number };

/** Keys sent while nothing is guessed: one entry for each that can bring a prompt, and one for a run of others. */
type Sent = { bringsPrompt: boolean; at: number };

/**
 * What to draw over the terminal: `text` starts `from` cells after the cursor.
 * A negative `from` is a place the shell hasn't erased yet. Everything from
 * there to the cursor's own cell is covered: half an answer to a Backspace
 * leaves the cursor on the letter.
 */
type Guess = { from: number; text: string };

const answerTo = (asked: Asked) => asked.letter ?? ERASED;

/**
 * Letters typed at the shell's prompt, guessed until the shell sends them
 * back. Keys and the shell's output go in; `guess` is what to show meanwhile.
 *
 * It reads bash's own answers: a letter comes back as itself, with a space and
 * a return after it at the right edge, and a Backspace as `\b` and an erase.
 * Any other output ends the guessing until the next prompt.
 *
 * A prompt that arrives while later keys are still on their way isn't one to
 * guess at: those keys may have started a command that asks for a password.
 */
export class TypeAhead {
  private promptBegun = false;
  private atPrompt = false;
  private taking = false;
  private sent: Sent[] = [];
  private typed = "";
  private asked: Asked[] = [];
  private answered = "";
  private edge = "";
  private afterLetter = false;
  private cutMark = "";
  private times: number[] = [];
  private slow = false;
  private readonly now: () => number;

  constructor(now: () => number) {
    this.now = now;
  }

  /** A key on its way to the shell. `normalScreen` is false while a program has the alternate one. */
  key(data: string, normalScreen = true): void {
    const plain = PLAIN_KEY.test(data);
    const erases = data === BACKSPACE && this.lineNow().line !== "";
    if (this.taking && normalScreen && (plain || erases)) {
      this.asked.push({ letter: plain ? data : null, at: this.now() });
      return;
    }
    this.taking = false;
    const at = this.now();
    for (const char of data) {
      const bringsPrompt = BRINGS_PROMPT.includes(char);
      const last = this.sent.at(-1);
      if (last && !last.bringsPrompt && !bringsPrompt) last.at = at;
      else this.sent.push({ bringsPrompt, at });
    }
  }

  output(data: string): void {
    const answersKeys = !data.startsWith(RESET);
    let rest = this.cutMark + data;
    this.cutMark = "";
    while (rest !== "") rest = this.atPrompt ? this.readAnswers(rest) : this.findPrompt(rest, answersKeys);
  }

  /** When the oldest letter has waited too long, or null when none waits. */
  get expiresAt(): number | null {
    const oldest = this.asked[0];
    return oldest ? oldest.at + ANSWER_LIMIT_MS : null;
  }

  expire(): void {
    if (this.expiresAt !== null && this.now() >= this.expiresAt) this.leavePrompt();
  }

  get guess(): Guess | null {
    if (!this.slow) return null;
    const { line, kept } = this.lineNow();
    if (kept === this.typed.length && line.length === kept) return null;
    const cursor = this.typed.length - (this.answered === "" ? 0 : 1) + this.edge.length;
    return { from: kept - cursor, text: line.slice(kept) };
  }

  /** The line once every key is answered, and how much of the answered line it keeps. */
  private lineNow(): { line: string; kept: number } {
    let line = this.typed;
    let kept = line.length;
    for (const { letter } of this.asked) {
      line = letter === null ? line.slice(0, -1) : line + letter;
      kept = Math.min(kept, line.length);
    }
    return { line, kept };
  }

  private findPrompt(data: string, answersKeys: boolean): string {
    const mark = MARK.exec(data);
    if (!mark) {
      this.cutMark = CUT_MARK.exec(data)?.[0] ?? "";
      return "";
    }
    this.sent = this.sent.filter(({ at }) => this.now() - at < ANSWER_LIMIT_MS);
    if (mark[1] === "A") {
      this.promptBegun = true;
      if (answersKeys) this.sent = this.sent.slice(this.sent.findIndex(({ bringsPrompt }) => bringsPrompt) + 1);
    }
    if (mark[1] === "C") this.promptBegun = false;
    if (mark[1] === "B" && this.promptBegun && this.sent.length === 0) {
      this.typed = "";
      this.atPrompt = true;
      this.taking = true;
    }
    return data.slice(mark.index + mark[0].length);
  }

  /** Matches the output with the keys that wait, and returns what is left at the first thing no key asked for. */
  private readAnswers(data: string): string {
    for (let i = 0; i < data.length; i++) {
      const asked = this.asked[0];
      if (asked && this.edge === "" && data[i] === answerTo(asked)[this.answered.length]) {
        this.answered += data[i];
        if (this.answered === answerTo(asked)) this.settle(asked);
      } else if (this.afterLetter && this.answered === "" && data[i] === RIGHT_EDGE[this.edge.length]) {
        this.edge += data[i];
        if (this.edge === RIGHT_EDGE) {
          this.edge = "";
          this.afterLetter = false;
        }
      } else {
        const rest = this.answered + data.slice(i);
        this.leavePrompt();
        return rest;
      }
    }
    return "";
  }

  private settle({ letter, at }: Asked): void {
    this.asked.shift();
    this.answered = "";
    this.afterLetter = letter !== null;
    this.typed = letter === null ? this.typed.slice(0, -1) : this.typed + letter;
    this.times = [...this.times, this.now() - at].slice(-SAMPLES);
    if (this.times.length < SAMPLES) return;
    const sorted = [...this.times].sort((a, b) => a - b);
    const median = ((sorted[SAMPLES / 2 - 1] ?? 0) + (sorted[SAMPLES / 2] ?? 0)) / 2;
    if (median > SHOW_ABOVE_MS) this.slow = true;
    if (median < HIDE_UNDER_MS) this.slow = false;
  }

  private leavePrompt(): void {
    this.atPrompt = false;
    this.taking = false;
    this.sent = [...this.asked.map(({ at }) => ({ bringsPrompt: false, at })), ...this.sent];
    this.asked = [];
    this.answered = "";
    this.edge = "";
    this.afterLetter = false;
  }
}
