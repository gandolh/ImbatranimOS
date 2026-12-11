import { afterEach, describe, expect, it, vi } from "vitest";
import { firstView } from "./firstView";

const screen = (width: number) =>
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({ matches: query === "(max-width: 599px)" && width < 600 }),
  });

afterEach(() => vi.unstubAllGlobals());

describe("the view Calendar opens on", () => {
  it("is the agenda on a phone, where a month's cells have no room for an event's name", () => {
    screen(390);
    expect(firstView()).toBe("agenda");
  });

  it("is the month from 600 px up, and where nothing says how wide the screen is", () => {
    screen(600);
    expect(firstView()).toBe("month");
    screen(1280);
    expect(firstView()).toBe("month");
    vi.stubGlobal("window", {});
    expect(firstView()).toBe("month");
  });
});
