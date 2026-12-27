import { describe, expect, it } from "vitest";
import { fitsAhead, isWithinReach, letGoBefore } from "./bufferWindow";

const MIB = 2 ** 20;

describe("what is read ahead", () => {
  it("is a minute of film", () => {
    expect(fitsAhead(160, 100, 0)).toBe(true);
    expect(fitsAhead(160.1, 100, 0)).toBe(false);
  });

  it("is less for a film so heavy that a minute of it is more than 64 MiB, but never under five seconds", () => {
    expect(fitsAhead(120, 100, 63 * MIB)).toBe(true);
    expect(fitsAhead(120, 100, 64 * MIB)).toBe(false);
    expect(fitsAhead(104, 100, 200 * MIB)).toBe(true);
  });
});

describe("what is let go of behind the playhead", () => {
  const every10 = [0, 10, 20, 30, 40, 50, 60];

  it("is nothing until the first piece is over half a minute old, then all before a piece's start", () => {
    expect(letGoBefore(30, every10, 0)).toBeNull();
    expect(letGoBefore(31, every10, 0)).toBeCloseTo(9.95);
    expect(letGoBefore(58, every10, 0)).toBeCloseTo(39.95);
  });

  it("is all but five seconds of a film with more than 32 MiB behind", () => {
    expect(letGoBefore(28, every10, 32 * MIB)).toBeNull();
    expect(letGoBefore(34, every10, 33 * MIB)).toBeCloseTo(29.95);
  });

  it("never reaches into the piece that is playing", () => {
    expect(letGoBefore(29, every10, 33 * MIB)).toBeCloseTo(19.95);
    expect(letGoBefore(95, [0, 50, 100], 0)).toBeCloseTo(49.95);
    expect(letGoBefore(95, [0, 100], 0)).toBeNull();
    expect(letGoBefore(95, [], 0)).toBeNull();
  });
});

describe("a seek", () => {
  const held: [number, number][] = [[100, 160]];

  it("is answered by what is held", () => {
    expect(isWithinReach(100, held, null)).toBe(true);
    expect(isWithinReach(159, held, null)).toBe(true);
    expect(isWithinReach(99, held, null)).toBe(false);
    expect(isWithinReach(160, held, null)).toBe(false);
  });

  it("waits for what is on its way when that is near", () => {
    const coming = { from: 100, readTo: 162 };
    expect(isWithinReach(166, held, coming)).toBe(true);
    expect(isWithinReach(168, held, coming)).toBe(false);
    expect(isWithinReach(99, held, coming)).toBe(false);
    expect(isWithinReach(104, [], { from: 100, readTo: 100 })).toBe(true);
  });
});
