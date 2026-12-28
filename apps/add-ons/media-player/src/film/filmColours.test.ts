import { describe, expect, it } from "vitest";
import { withColours } from "./filmColours";

const film = (config: Partial<VideoDecoderConfig> = {}): VideoDecoderConfig => ({
  codec: "avc1.42c00a",
  codedWidth: 640,
  codedHeight: 360,
  colorSpace: { fullRange: false },
  ...config,
});
const BT601 = { primaries: "smpte170m", transfer: "smpte170m", matrix: "smpte170m", fullRange: false };
const BT709 = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false };

describe("the colours of a film that names none", () => {
  it("are BT.601 under 720 lines and BT.709 from there on", () => {
    expect(withColours(film({ codedHeight: 719 }), "avc").colorSpace).toEqual(BT601);
    expect(withColours(film({ codedHeight: 720 }), "avc").colorSpace).toEqual(BT709);
    expect(withColours(film({ codedHeight: 1080 }), "hevc").colorSpace).toEqual(BT709);
  });

  it("go by the lines it is shown with, when its pixels aren't square", () => {
    const narrow = film({ codedWidth: 960, codedHeight: 576, displayAspectWidth: 960, displayAspectHeight: 1152 });
    expect(withColours(narrow, "avc").colorSpace).toEqual(BT709);
  });

  it("are BT.601 at every size for VP9 and AV1", () => {
    expect(withColours(film({ codedHeight: 1080 }), "vp9").colorSpace).toEqual(BT601);
    expect(withColours(film({ codedHeight: 1080 }), "av1").colorSpace).toEqual(BT601);
  });

  it("keep the range the film has, and the configuration that was given", () => {
    const given = film({
      colorSpace: { primaries: undefined, transfer: undefined, matrix: undefined, fullRange: true },
    });
    const kept = structuredClone(given);
    expect(withColours(given, "avc")).toEqual({ ...kept, colorSpace: { ...BT601, fullRange: true } });
    expect(given).toEqual(kept);
  });
});

it.each(["primaries", "transfer", "matrix"] as const)("a film that names its %s alone stays as it is", (named) => {
  const given = film({ colorSpace: { [named]: "bt709", fullRange: false } });
  expect(withColours(given, "avc").colorSpace).toEqual({ [named]: "bt709", fullRange: false });
});
