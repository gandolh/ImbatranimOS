import { describe, expect, it } from "vitest";
import { STRIP_FADE, cutEnds, scrollToShow } from "./taskStrip";

const phone = { clientWidth: 61, scrollWidth: 192 };
const tablet = { clientWidth: 300, scrollWidth: 400 };

describe("scrollToShow", () => {
  it("leaves a strip that does not scroll alone", () => {
    expect(scrollToShow({ left: 100, width: 90 }, { scrollLeft: 0, clientWidth: 600, scrollWidth: 600 })).toBeNull();
  });

  it("brings the fourth task of four into a phone's strip, as far as the strip scrolls", () => {
    expect(scrollToShow({ left: 144, width: 48 }, { ...phone, scrollLeft: 0 })).toBe(131);
  });

  it("brings the first task back from the end", () => {
    expect(scrollToShow({ left: 0, width: 48 }, { ...phone, scrollLeft: 131 })).toBe(0);
  });

  it("centres a task the strip has no room to show clear of both fades", () => {
    const next = scrollToShow({ left: 48, width: 48 }, { ...phone, scrollLeft: 0 });
    expect(next).toBeCloseTo(48 - (61 - 48) / 2);
  });

  it("shows the middle of a task wider than the strip", () => {
    expect(scrollToShow({ left: 144, width: 48 }, { clientWidth: 35, scrollWidth: 192, scrollLeft: 0 })).toBe(
      144 + (48 - 35) / 2,
    );
  });

  it("keeps a task clear of the fade where the strip has room", () => {
    expect(scrollToShow({ left: 320, width: 60 }, { ...tablet, scrollLeft: 0 })).toBe(320 + 60 + STRIP_FADE - 300);
    expect(scrollToShow({ left: 150, width: 60 }, { ...tablet, scrollLeft: 100 })).toBeNull();
    expect(scrollToShow({ left: 110, width: 60 }, { ...tablet, scrollLeft: 100 })).toBe(110 - STRIP_FADE);
  });
});

describe("cutEnds", () => {
  it("names the ends with tasks past them", () => {
    expect(cutEnds({ ...phone, scrollLeft: 0 })).toEqual({ start: false, end: true });
    expect(cutEnds({ ...phone, scrollLeft: 60 })).toEqual({ start: true, end: true });
    expect(cutEnds({ ...phone, scrollLeft: 131 })).toEqual({ start: true, end: false });
    expect(cutEnds({ scrollLeft: 0, clientWidth: 600, scrollWidth: 600 })).toEqual({ start: false, end: false });
  });
});
