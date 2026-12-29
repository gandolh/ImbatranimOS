import { afterEach, describe, expect, it, vi } from "vitest";
import { openFilm } from "./openFilm";
import { browserWithMediaSource, makeFilm, Player, serve, settled } from "./testFilm";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(film: Parameters<typeof makeFilm>[0], from = 0, edit = (file: Uint8Array) => file) {
  const browser = browserWithMediaSource();
  const server = serve(edit(await makeFilm(film)));
  const player = new Player();
  const closing = new AbortController();
  const onFailed = vi.fn();
  const onSilent = vi.fn();
  const start = await openFilm(player as unknown as HTMLVideoElement, "/film.mkv", {
    signal: closing.signal,
    from: () => from,
    onFailed,
    onSilent,
  });
  /** The film's seconds the browser holds, picture first. */
  const held = () => browser.film().buffers.map((buffer) => [buffer.held[0]?.[0], buffer.held.at(-1)?.[1]]);
  return { browser, server, player, closing, onFailed, onSilent, start, held };
}

describe("a film rewrapped in the tab", () => {
  it("holds a minute ahead of the playhead and no more, picture and sound", async () => {
    const { start, player, held, browser } = await open({ seconds: 300, keyEvery: 5, sound: "aac" });
    expect(start).toBe("playing");
    expect(player.src).toBe("blob:film");
    expect(browser.film().types).toEqual(['video/mp4; codecs="avc1.42c00a"', 'audio/mp4; codecs="mp4a.40.2"']);
    const [picture, sound] = await settled(held);
    // The second at 60 is read; the group of pictures it starts closes with the next one.
    expect(picture).toEqual([0, 60]);
    expect(sound[0]).toBe(0);
    expect(sound[1]).toBeGreaterThanOrEqual(58);
    expect(sound[1]).toBeLessThanOrEqual(61);
    player.playTo(20);
    expect((await settled(held))[0]).toEqual([0, 80]);
  });

  it("lets go of what is more than half a minute behind", async () => {
    const { player, held } = await open({ seconds: 300, keyEvery: 5, sound: "aac" });
    await settled(held);
    player.playTo(29);
    expect((await settled(held))[0]).toEqual([0, 85]);
    player.playTo(47);
    const [picture, sound] = await settled(held);
    expect(picture[0]).toBeGreaterThanOrEqual(17);
    expect(picture[0]).toBeLessThanOrEqual(47);
    expect(sound[0]).toBeGreaterThanOrEqual(17);
    expect(sound[0]).toBeLessThanOrEqual(47);
  });

  it("keeps the pictures being shown when a whole group is longer than what it lets go", async () => {
    const { player, held } = await open({ seconds: 300, keyEvery: 50 });
    await settled(held);
    player.playTo(45);
    await settled(held);
    player.playTo(95);
    const [picture] = await settled(held);
    expect(picture[0]).toBe(50);
  });

  it("starts again at a seek outside what it holds, and reads nothing in between", async () => {
    const { player, held, server } = await open({ seconds: 3000, keyEvery: 5, sound: "aac", bytes: 16384 });
    await settled(held);
    const before = server.asked.length;
    player.currentTime = 2502;
    const [picture] = await settled(held);
    expect(picture).toEqual([2500, 2560]);
    const size = Math.max(...server.asked.map(([, to]) => to));
    expect(server.asked.slice(before).filter(([from]) => from > size * 0.4 && from < size * 0.75)).toEqual([]);
  });

  it("goes on with the same conversion after a seek inside what it holds", async () => {
    const { player, held } = await open({ seconds: 300, keyEvery: 5 });
    await settled(held);
    player.currentTime = 33;
    expect((await settled(held))[0]).toEqual([0, 90]);
  });

  it("begins at the second it is given", async () => {
    const { player, held } = await open({ seconds: 300, keyEvery: 5 }, 142);
    expect(player.currentTime).toBe(142);
    expect((await settled(held))[0]).toEqual([140, 200]);
  });

  it("has ended once all of it is there, also when the beginning is let go after that", async () => {
    const { player, held, browser } = await open({ seconds: 80, keyEvery: 5, sound: "aac" });
    player.playTo(25);
    await settled(held);
    expect(browser.film().readyState).toBe("ended");
    player.playTo(70);
    expect((await settled(held))[0][0]).toBeGreaterThanOrEqual(40);
    expect(browser.film().readyState).toBe("ended");
  });

  it("says that a picture is HEVC when the browser can't decode it, and leaves the element alone", async () => {
    const { start, player } = await open({ seconds: 10, keyEvery: 5, picture: "hevc" });
    expect(start).toBe("no HEVC");
    expect(player.src).toBe("");
  });

  it("tells once that the file can't be read any more", async () => {
    const { player, server, held, onFailed } = await open({ seconds: 3000, keyEvery: 5, sound: "aac", bytes: 16384 });
    await settled(held);
    server.down = true;
    player.currentTime = 2502;
    await settled(() => onFailed.mock.calls.length);
    expect(onFailed.mock.calls).toEqual([["network"]]);
  });

  it("asks for nothing more once it is closed", async () => {
    const { player, server, held, closing, onFailed } = await open({ seconds: 3000, keyEvery: 5, bytes: 16384 });
    await settled(held);
    closing.abort();
    const asked = server.asked.length;
    player.playTo(1000);
    player.currentTime = 2000;
    await settled(() => server.asked.length);
    expect(server.asked).toHaveLength(asked);
    expect(player.src).toBe("");
    expect(onFailed).not.toHaveBeenCalled();
  });
});

describe("a film whose replies are cut in the middle", () => {
  /** A film that plays, sent to a part that wasn't read yet, where the replies are cut. The waits pass by a clock of the test. */
  async function openAndCut(cuts: Awaited<ReturnType<typeof open>>["server"]["cuts"]) {
    const film = await open({ seconds: 3000, keyEvery: 5, sound: "aac", bytes: 16384 });
    await settled(film.held);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const before = film.server.asked.length;
    film.server.cuts = cuts;
    film.player.currentTime = 2502;
    return { ...film, askedSince: () => film.server.asked.slice(before) };
  }
  /** In small steps, so that everything that moves between two waits comes to its end. */
  async function pass(ms: number) {
    for (let gone = 0; gone < ms; gone += 10) await vi.advanceTimersByTimeAsync(10);
  }

  it.each(["error", "no error"] as const)("asks again for a part that was cut once, with %s", async (how) => {
    const { held, onFailed, askedSince } = await openAndCut([how]);
    await pass(490);
    const [cut] = askedSince();
    const times = () => askedSince().filter(([from]) => from === cut[0]).length;
    expect(times()).toBe(1);
    await pass(500);
    expect(times()).toBe(2);
    expect(held()[0]).toEqual([2500, 2560]);
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("tells once that the network failed when every reply is cut, after four tries", async () => {
    const { onFailed, askedSince } = await openAndCut(Array.from({ length: 100 }, () => "error"));
    await pass(3400);
    expect(onFailed).not.toHaveBeenCalled();
    await pass(400);
    expect(onFailed.mock.calls).toEqual([["network"]]);
    const [cut] = askedSince();
    expect(askedSince().filter(([from]) => from === cut[0])).toHaveLength(4);
  });

  it("asks for nothing more when it is closed in the middle of a reply", async () => {
    const { closing, onFailed, askedSince } = await openAndCut(Array.from({ length: 100 }, () => "held"));
    await pass(100);
    const asked = askedSince().length;
    expect(asked).toBeGreaterThan(0);
    closing.abort();
    await pass(10);
    expect(vi.getTimerCount()).toBe(0);
    await pass(4000);
    expect(askedSince()).toHaveLength(asked);
    expect(onFailed).not.toHaveBeenCalled();
  });
});

describe("a film with more than one sound track", () => {
  const AAC = 'audio/mp4; codecs="mp4a.40.2"';
  const OPUS = 'audio/mp4; codecs="opus"';

  /**
   * What the browser is given beside the picture: the sound that is heard, or nothing for a silent film. `tags` turns codes
   * of the file into language tags of the same length.
   */
  async function heard(
    sound: Extract<Parameters<typeof makeFilm>[0]["sound"], unknown[]>,
    tags: Record<string, string> = {},
  ) {
    const { browser, start } = await open({ seconds: 10, keyEvery: 5, sound }, 0, (file) => withTags(file, tags));
    expect(start).toBe("playing");
    return browser.film().types.slice(1);
  }

  /** The element of a tag (`LanguageBCP47`) and that of a code (`Language`) differ in the last byte of their ID. */
  function withTags(file: Uint8Array, tags: Record<string, string>) {
    const text = (from: number, to: number) => String.fromCharCode(...file.subarray(from, to));
    for (const [code, tag] of Object.entries(tags)) {
      const at = [...file.keys()].findIndex((i) => text(i, i + 7) === `\x22\xb5\x9c\x83${code}`);
      expect(at).toBeGreaterThan(0);
      file.set([0x9d, 0x83, ...[...tag].map((letter) => letter.charCodeAt(0))], at + 2);
    }
    return file;
  }

  it("plays the main one when it can, whatever comes after it", async () => {
    const others = [{ codec: "opus", language: "eng" }] as const;
    expect(await heard([{ codec: "aac", language: "eng" }, ...others])).toEqual([AAC]);
    expect(await heard([{ codec: "aac", language: "eng", disposition: { commentary: true } }, ...others])).toEqual([
      AAC,
    ]);
  });

  it("plays the next one in the same language when the main one can't be played", async () => {
    expect(
      await heard([
        { codec: "dts", language: "eng" },
        { codec: "opus", language: "eng" },
        { codec: "aac", language: "eng" },
      ]),
    ).toEqual([OPUS]);
    expect(
      await heard([
        { codec: "dts", language: "eng" },
        { codec: "dts", language: "eng" },
        { codec: "aac", language: "ron" },
        { codec: "opus", language: "eng" },
      ]),
    ).toEqual([OPUS]);
  });

  it("counts the two codes and the tag of a language as one", async () => {
    const film = (main: string, other: string) =>
      [
        { codec: "dts", language: main },
        { codec: "aac", language: other },
      ] as const;
    expect(await heard([...film("ron", "rum")])).toEqual([AAC]);
    expect(await heard([...film("rum", "ron")])).toEqual([AAC]);
    expect(await heard([...film("rum", "ron")], { ron: "ro-" })).toEqual([AAC]);
    expect(await heard([...film("ron", "eng")])).toEqual([]);
  });

  it("compares a tag that names no language as it is written", async () => {
    const film = [
      { codec: "dts", language: "qaa" },
      { codec: "aac", language: "qab" },
      { codec: "opus", language: "qac" },
    ] as const;
    expect(await heard([...film], { qaa: "x-a", qab: "i-a", qac: "x-b" })).toEqual([OPUS]);
    expect(await heard([...film], { qaa: "x-a" })).toEqual([]);
  });

  it("keeps an unknown language apart from every other", async () => {
    expect(await heard([{ codec: "dts" }, { codec: "aac", language: "ron" }])).toEqual([]);
    expect(await heard([{ codec: "dts", language: "ron" }, { codec: "aac" }])).toEqual([]);
  });

  it("counts two that name no language as the same", async () => {
    expect(await heard([{ codec: "dts" }, { codec: "aac" }])).toEqual([AAC]);
  });

  it("stays silent rather than change its language", async () => {
    expect(
      await heard([
        { codec: "dts", language: "eng" },
        { codec: "aac", language: "ron" },
      ]),
    ).toEqual([]);
    expect(await heard([{ codec: "dts", language: "eng" }, { codec: "aac" }])).toEqual([]);
  });

  it.each(["commentary", "hearingImpaired", "visuallyImpaired"] as const)(
    "passes over a track that is marked %s",
    async (mark) => {
      const marked = { codec: "aac", language: "eng", disposition: { [mark]: true } } as const;
      expect(await heard([{ codec: "dts", language: "eng" }, marked])).toEqual([]);
      expect(await heard([{ codec: "dts", language: "eng" }, marked, { codec: "opus", language: "eng" }])).toEqual([
        OPUS,
      ]);
    },
  );
});

describe("a film whose sound can't be played", () => {
  /** What it tells of the sound, one entry for each time it does. */
  async function told(film: Pick<Parameters<typeof makeFilm>[0], "picture" | "sound" | "dtsAs">) {
    const { onSilent } = await open({ seconds: 10, keyEvery: 5, ...film });
    return onSilent.mock.calls;
  }

  it("tells once which sound it is", async () => {
    expect(await told({ sound: "dts" })).toEqual([["DTS"]]);
    expect(await told({ sound: "truehd" })).toEqual([["Dolby TrueHD"]]);
  });

  it("tells of one that it has no name for", async () => {
    expect(await told({ sound: "dts", dtsAs: "A_XYZ" })).toEqual([[null]]);
  });

  it("names the main one when the sound that would play is in another language", async () => {
    const sound = [
      { codec: "truehd", language: "eng" },
      { codec: "dts", language: "eng" },
      { codec: "aac", language: "ron" },
    ] as const;
    expect(await told({ sound: [...sound] })).toEqual([["Dolby TrueHD"]]);
  });

  it("tells nothing when it has no sound, or one that plays", async () => {
    expect(await told({})).toEqual([]);
    expect(await told({ sound: "aac" })).toEqual([]);
    expect(await told({ sound: [{ codec: "dts" }, { codec: "opus" }] })).toEqual([]);
  });

  it("tells nothing when the film isn't played at all", async () => {
    expect(await told({ sound: "dts", picture: "hevc" })).toEqual([]);
  });
});

describe("the colours of a rewrapped film", () => {
  /** The colr box of the first piece: primaries, transfer and matrix by their numbers in ISO 23091-2, then the range. */
  async function colr(film: Pick<Parameters<typeof makeFilm>[0], "size" | "colours">) {
    const { browser, held } = await open({ seconds: 10, keyEvery: 5, ...film });
    await settled(held);
    const first = browser.film().buffers[0].first ?? new Uint8Array();
    const at = [...first.keys()].find((i) => String.fromCharCode(...first.subarray(i, i + 8)) === "colrnclx");
    if (at === undefined) return null;
    const view = new DataView(first.buffer, first.byteOffset + at + 8, 7);
    return [view.getUint16(0), view.getUint16(2), view.getUint16(4), view.getUint8(6)];
  }

  it("are named by the size of the picture when the film names none", async () => {
    expect(await colr({ size: [1276, 718] })).toEqual([6, 6, 6, 0]);
    expect(await colr({ size: [1280, 720] })).toEqual([1, 1, 1, 0]);
  });

  it("are the film's own when it names them, whatever its size", async () => {
    const named = (name: "bt709" | "smpte170m") => ({
      primaries: name,
      transfer: name,
      matrix: name,
      fullRange: false,
    });
    expect(await colr({ size: [640, 360], colours: named("bt709") })).toEqual([1, 1, 1, 0]);
    expect(await colr({ size: [1280, 720], colours: named("smpte170m") })).toEqual([6, 6, 6, 0]);
  });

  it("stay as they are when it names one of the three", async () => {
    expect(await colr({ size: [640, 360], colours: { matrix: "bt709" } })).toEqual([2, 2, 1, 0]);
  });
});

describe("a film with Dolby sound", () => {
  it("starts the decoder's worker from a file of our own address, never from a blob", async () => {
    const workers: string[] = [];
    vi.stubGlobal(
      "Worker",
      class extends EventTarget {
        constructor(url: string | URL) {
          super();
          workers.push(String(url));
        }
        postMessage() {}
        terminate() {}
      },
    );
    vi.stubGlobal("AudioEncoder", {
      isConfigSupported: async (config: { codec: string }) => ({ supported: config.codec === "opus" }),
    });
    const { start, browser } = await open({ seconds: 20, keyEvery: 5, sound: "ac3" });
    expect(start).toBe("playing");
    expect(browser.film().types[1]).toBe('audio/mp4; codecs="opus"');
    await settled(() => workers.length);
    expect(workers).toHaveLength(1);
    expect(workers[0]).toMatch(/^\/[^/].*\/mediabunny-ac3\.worker\.js$/);
  });
});
