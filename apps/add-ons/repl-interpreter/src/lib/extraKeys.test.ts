import { describe, expect, it } from "vitest";
import { keySequence, withModifiers } from "./extraKeys";

const CTRL = { ctrl: true, alt: false };
const ALT = { ctrl: false, alt: true };
const BOTH = { ctrl: true, alt: true };

describe("the bytes a key sends", () => {
  it("sends Esc, Tab and the arrows as a keyboard does", () => {
    expect(keySequence("escape", false)).toBe("\x1b");
    expect(keySequence("tab", false)).toBe("\t");
    expect(keySequence("up", false)).toBe("\x1b[A");
    expect(keySequence("down", false)).toBe("\x1b[B");
    expect(keySequence("right", false)).toBe("\x1b[C");
    expect(keySequence("left", false)).toBe("\x1b[D");
  });

  it("sends the application form of the arrows when the program asked for it", () => {
    expect(keySequence("up", true)).toBe("\x1bOA");
    expect(keySequence("left", true)).toBe("\x1bOD");
    expect(keySequence("tab", true)).toBe("\t");
  });
});

describe("a key with Ctrl or Alt held", () => {
  it("makes a letter its control character with Ctrl, in either case", () => {
    expect(withModifiers("c", CTRL)).toBe("\x03");
    expect(withModifiers("C", CTRL)).toBe("\x03");
    expect(withModifiers("d", CTRL)).toBe("\x04");
    expect(withModifiers("z", CTRL)).toBe("\x1a");
  });

  it("maps space, @, [, \\, ], ^, _ and ? with Ctrl as a terminal does", () => {
    expect(withModifiers(" ", CTRL)).toBe("\x00");
    expect(withModifiers("@", CTRL)).toBe("\x00");
    expect(withModifiers("[", CTRL)).toBe("\x1b");
    expect(withModifiers("\\", CTRL)).toBe("\x1c");
    expect(withModifiers("]", CTRL)).toBe("\x1d");
    expect(withModifiers("^", CTRL)).toBe("\x1e");
    expect(withModifiers("_", CTRL)).toBe("\x1f");
    expect(withModifiers("?", CTRL)).toBe("\x7f");
    expect(withModifiers("\x7f", CTRL)).toBe("\b");
  });

  it("leaves a key with no control form as it is under Ctrl", () => {
    expect(withModifiers("1", CTRL)).toBe("1");
    expect(withModifiers("\t", CTRL)).toBe("\t");
    expect(withModifiers("\x1b", CTRL)).toBe("\x1b");
  });

  it("puts Esc before the key with Alt, after Ctrl's change", () => {
    expect(withModifiers("b", ALT)).toBe("\x1bb");
    expect(withModifiers("\x1b", ALT)).toBe("\x1b\x1b");
    expect(withModifiers("\r", ALT)).toBe("\x1b\r");
    expect(withModifiers("x", BOTH)).toBe("\x1b\x18");
    expect(withModifiers("é", ALT)).toBe("\x1bé");
    expect(withModifiers("😀", ALT)).toBe("\x1b😀");
  });

  it("sends an arrow in its modified form, from either arrow form", () => {
    expect(withModifiers("\x1b[A", CTRL)).toBe("\x1b[1;5A");
    expect(withModifiers("\x1bOD", ALT)).toBe("\x1b[1;3D");
    expect(withModifiers("\x1b[C", BOTH)).toBe("\x1b[1;7C");
  });

  it("is no key for several characters or the terminal's own replies, so they pass untouched", () => {
    expect(withModifiers("ls", CTRL)).toBeNull();
    expect(withModifiers("\x1b[12;5R", CTRL)).toBeNull();
    expect(withModifiers("\x1b[I", ALT)).toBeNull();
    expect(withModifiers("\x1b[<0;3;4M", CTRL)).toBeNull();
    expect(withModifiers("\x1b[200~a\x1b[201~", CTRL)).toBeNull();
  });

  it("changes nothing with neither held", () => {
    expect(withModifiers("c", { ctrl: false, alt: false })).toBe("c");
    expect(withModifiers("\x1b[A", { ctrl: false, alt: false })).toBe("\x1b[A");
  });
});
