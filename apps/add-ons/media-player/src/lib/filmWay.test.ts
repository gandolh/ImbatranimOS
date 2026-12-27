import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isRewrappedAfter, isRewrappedFirst } from "./filmWay";

const NETWORK = { code: 2 };
const DECODE = { code: 3 };
const NOT_SUPPORTED = { code: 4 };

beforeEach(() => {
  vi.stubGlobal("MediaSource", class {});
  vi.stubGlobal("MediaError", { MEDIA_ERR_SRC_NOT_SUPPORTED: 4 });
});
afterEach(() => vi.unstubAllGlobals());

describe("the way a file is opened", () => {
  it("is the browser's own player for everything but an MKV", () => {
    expect(isRewrappedFirst("Films/Night.MKV", "video")).toBe(true);
    for (const name of ["a.mp4", "a.webm", "a.mov", "a.m4v", "a.ogv", "mkv", "a.mkv.mp4"]) {
      expect(isRewrappedFirst(`Films/${name}`, "video")).toBe(false);
    }
    expect(isRewrappedFirst("Music/a.mp3", "audio")).toBe(false);
  });

  it("is the other way for a film that the browser's own player refuses", () => {
    expect(isRewrappedAfter(NOT_SUPPORTED, "video")).toBe(true);
    expect(isRewrappedAfter(NOT_SUPPORTED, "audio")).toBe(false);
    expect(isRewrappedAfter(NETWORK, "video")).toBe(false);
    expect(isRewrappedAfter(DECODE, "video")).toBe(false);
    expect(isRewrappedAfter(null, "video")).toBe(false);
  });

  it("is the browser's own player alone where there are no Media Source Extensions, as on an iPhone", () => {
    vi.stubGlobal("MediaSource", undefined);
    expect(isRewrappedFirst("Films/Night.mkv", "video")).toBe(false);
    expect(isRewrappedAfter(NOT_SUPPORTED, "video")).toBe(false);
  });
});
