// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOpenedFilesForTest, SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { browserWithMediaSource, makeFilm, serve, settled } from "./film/testFilm";
import { MediaPlayer } from "./MediaPlayer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const TRACKS = ["a.mp3", "b.mp3"].map((name) => ({
  name,
  path: `Music/${name}`,
  type: "file",
  size: 1,
  modifiedAt: "",
}));

/** The browser's store: this Node has a `localStorage` of its own that is undefined without a file for it. */
function fakeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
    clear: () => values.clear(),
  } as unknown as Storage;
}

let container: HTMLDivElement;
let root: Root;
let state: string | null;
let opened: { root: string; openPath: string } | null;
const play = vi.fn(async () => undefined);

function system(): SystemHandle {
  const unsubscribe = () => () => undefined;
  return {
    windowId: "w1",
    fs: { downloadUrl: (_root: string, path: string) => `/dl/${path}`, reopenRecent: async () => undefined },
    http: { get: async () => ({ data: TRACKS, status: 200, headers: {} }) },
    window: {
      isFocused: () => true,
      savedState: () => state,
      saveState: (value: string | null) => void (state = value),
    },
    intents: {
      onIntent: (cb: (payload: unknown) => void) => {
        if (opened) cb(opened);
        return () => undefined;
      },
    },
    shortcuts: { register: unsubscribe, document: unsubscribe },
    notify: () => "",
    on: unsubscribe,
  } as unknown as SystemHandle;
}

async function mount() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SystemProvider system={system()}>
          <MediaPlayer windowId="w1" />
        </SystemProvider>
      </QueryClientProvider>,
    );
  });
  await act(async () => new Promise((r) => setTimeout(r, 0)));
}

async function reload() {
  act(() => root.unmount());
  root = createRoot(container);
  resetOpenedFilesForTest();
  play.mockClear();
  opened = null;
  await mount();
}

const media = () => container.querySelector<HTMLMediaElement>("audio, video")!;
/** jsdom plays nothing: the element gets its length and place by hand, as a browser reports them. */
function loadTrack(seconds: number) {
  const el = media();
  Object.defineProperty(el, "duration", { configurable: true, value: seconds });
  Object.defineProperty(el, "currentTime", { configurable: true, writable: true, value: 0 });
  act(() => void el.dispatchEvent(new Event("loadedmetadata")));
}
function playTo(second: number) {
  media().currentTime = second;
  act(() => void media().dispatchEvent(new Event("timeupdate")));
}

beforeEach(() => {
  vi.stubGlobal("localStorage", fakeStorage());
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  resetOpenedFilesForTest();
  state = null;
  opened = { root: "home", openPath: "Music/a.mp3" };
  play.mockClear();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a Media Player window after a reload", () => {
  it("has its track at its second, paused", async () => {
    await mount();
    loadTrack(300);
    playTo(42.7);
    await reload();
    expect(media().getAttribute("src")).toBe("/dl/Music/a.mp3");
    loadTrack(300);
    expect(media().currentTime).toBe(42);
    expect(play).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Resumed at");
  });

  it("has the track chosen from the list, from its beginning until it played", async () => {
    await mount();
    loadTrack(300);
    playTo(42);
    const row = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("b.mp3"))!;
    await act(async () => row.click());
    expect(play).toHaveBeenCalled();
    await reload();
    expect(media().getAttribute("src")).toBe("/dl/Music/b.mp3");
    loadTrack(300);
    expect(media().currentTime).toBe(0);
    expect(play).not.toHaveBeenCalled();
  });

  it("keeps the second through a second reload before the track has loaded", async () => {
    state = '{"root":"home","path":"Music/a.mp3","second":42}';
    opened = null;
    await mount();
    await reload();
    loadTrack(300);
    expect(media().currentTime).toBe(42);
  });

  it("is at its second when the browser had the track before the window listened", async () => {
    let at = 0;
    const known = HTMLMediaElement.prototype;
    vi.spyOn(known, "readyState", "get").mockReturnValue(4);
    vi.spyOn(known, "duration", "get").mockReturnValue(300);
    vi.spyOn(known, "currentTime", "get").mockImplementation(() => at);
    vi.spyOn(known, "currentTime", "set").mockImplementation((second) => void (at = second));
    state = '{"root":"home","path":"Music/a.mp3","second":42}';
    opened = null;
    await mount();
    expect(at).toBe(42);
    expect(container.textContent).toContain("5:00");
  });

  it("opens empty from a state that names no track in the home", async () => {
    state = '{"root":"home","path":"../a.mp3","second":42}';
    opened = null;
    await mount();
    expect(container.textContent).toContain("Nothing open");
  });
});

const BLOCKED = "Playback was blocked by the browser. Press play to start.";

describe("a track the browser won't start by itself", () => {
  const button = (name: string) => container.querySelector<HTMLButtonElement>(`[aria-label="${name}"]`);
  const refuseOnce = (name: string) => play.mockImplementationOnce(() => Promise.reject(new DOMException("no", name)));
  /** Chosen from the queue, where a track starts without its own Play button. */
  async function choose(name: string) {
    await mount();
    const row = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(name));
    await act(async () => row?.click());
  }
  async function pressPlay() {
    play.mockImplementationOnce(async () => void media().dispatchEvent(new Event("play")));
    await act(async () => button("Play")?.click());
  }
  function fail(code: number) {
    vi.stubGlobal("MediaError", { MEDIA_ERR_NETWORK: 2, MEDIA_ERR_DECODE: 3, MEDIA_ERR_SRC_NOT_SUPPORTED: 4 });
    Object.defineProperty(media(), "error", { configurable: true, value: { code } });
    act(() => void media().dispatchEvent(new Event("error")));
  }

  it("says so until it plays", async () => {
    refuseOnce("NotAllowedError");
    await choose("b.mp3");
    expect(container.textContent).toContain(BLOCKED);
    expect(button("Pause")).toBeNull();
    await pressPlay();
    expect(container.textContent).not.toContain(BLOCKED);
    expect(container.textContent).not.toContain("Download instead");
    expect(button("Pause")).not.toBeNull();
  });

  it.each(["AbortError", "NotSupportedError"])("says nothing of a start that ended with %s", async (name) => {
    refuseOnce(name);
    await choose("b.mp3");
    expect(play).toHaveBeenCalled();
    expect(container.textContent).not.toContain(BLOCKED);
    expect(container.textContent).not.toContain("Download instead");
  });

  it("says what is wrong with the file rather than that, and goes on saying it when Play is pressed", async () => {
    refuseOnce("NotAllowedError");
    await choose("b.mp3");
    fail(3);
    const wrong = "b.mp3. This file is corrupt or uses an encoding this browser can't decode.";
    expect(container.textContent).toContain(wrong);
    expect(container.textContent).not.toContain(BLOCKED);
    refuseOnce("NotAllowedError");
    await act(async () => button("Play")?.click());
    expect(container.textContent).not.toContain(BLOCKED);
    await pressPlay();
    expect(container.textContent).toContain(wrong);
  });
});

describe("a film in the Media Player", () => {
  let at: number;
  let browser: ReturnType<typeof browserWithMediaSource>;

  /** The window as it comes back with `path` at a second, once nothing moves any more. */
  async function openAt(path: string, second: number) {
    state = JSON.stringify({ root: "home", path, second });
    opened = null;
    await mount();
    await rest();
  }
  const rest = () => act(async () => void (await settled(() => [media().src, container.textContent, held()])));
  const held = () => browser.film()?.buffers.map((buffer) => buffer.held);
  async function refuse(code: number) {
    Object.defineProperty(media(), "error", { configurable: true, value: { code } });
    act(() => void media().dispatchEvent(new Event("error")));
    await rest();
  }

  beforeEach(() => {
    at = 0;
    browser = browserWithMediaSource();
    vi.stubGlobal("MediaError", { MEDIA_ERR_NETWORK: 2, MEDIA_ERR_DECODE: 3, MEDIA_ERR_SRC_NOT_SUPPORTED: 4 });
    const element = HTMLMediaElement.prototype;
    vi.spyOn(element, "load").mockImplementation(function (this: HTMLMediaElement) {
      at = 0;
      this.dispatchEvent(new Event("timeupdate"));
    });
    vi.spyOn(element, "currentTime", "get").mockImplementation(() => at);
    vi.spyOn(element, "currentTime", "set").mockImplementation((second) => void (at = second));
  });

  it("is at its second after a reload, paused, and reads the film from there", async () => {
    serve(await makeFilm({ seconds: 300, keyEvery: 10 }));
    await openAt("Films/a.mkv", 142);
    expect(media().getAttribute("src")).toBe("blob:film");
    expect(held()?.[0][0]).toEqual([140, 150]);
    act(() => void media().dispatchEvent(new Event("loadedmetadata")));
    expect(at).toBe(142);
    expect(play).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Resumed at");
  });

  it("goes to the browser's own player when it is no MKV, and nothing else is asked for", async () => {
    const server = serve(await makeFilm({ seconds: 20, keyEvery: 10 }));
    for (const path of ["Films/a.mp4", "Films/a.webm", "Music/a.mp3"]) {
      await openAt(path, 0);
      expect(media().getAttribute("src")).toBe(`/dl/${path}`);
      act(() => root.unmount());
      root = createRoot(container);
    }
    expect(server.asked).toEqual([]);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("is tried the other way when the browser's own player refuses it, at its second", async () => {
    serve(await makeFilm({ seconds: 300, keyEvery: 10 }));
    await openAt("Films/a.mp4", 142);
    await refuse(4);
    expect(media().getAttribute("src")).toBe("blob:film");
    expect(held()?.[0][0]).toEqual([140, 150]);
    expect(container.textContent).not.toContain("a.mp4. ");
  });

  it("is tried the other way once, also when the browser refuses what comes of that", async () => {
    serve(await makeFilm({ seconds: 20, keyEvery: 10 }));
    await openAt("Films/a.mp4", 0);
    await refuse(4);
    expect(container.textContent).not.toContain("can't play");
    await refuse(4);
    expect(container.textContent).toContain("a.mp4. This browser can't play this file format.");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("says no more that the browser blocked it once it is tried the other way", async () => {
    serve(await makeFilm({ seconds: 20, keyEvery: 10 }));
    await openAt("Films/a.mp4", 0);
    play.mockImplementationOnce(() => Promise.reject(new DOMException("no", "NotAllowedError")));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Play"]')?.click());
    expect(container.textContent).toContain(BLOCKED);
    await refuse(4);
    expect(media().getAttribute("src")).toBe("blob:film");
    expect(container.textContent).not.toContain(BLOCKED);
  });

  it("says what the browser said when the other way can't play it either", async () => {
    serve(new Uint8Array(4096));
    await openAt("Films/a.webm", 0);
    await refuse(4);
    expect(container.textContent).toContain("a.webm. This browser can't play this file format.");
  });

  it("names HEVC for an MKV whose picture this device can't decode", async () => {
    serve(await makeFilm({ seconds: 20, keyEvery: 10, picture: "hevc" }));
    await openAt("Films/a.mkv", 0);
    expect(container.textContent).toContain("a.mkv. This browser can't play this file format.");
    expect(container.textContent).toContain("H.265/HEVC is the usual one.");
  });

  it("leaves an MKV that isn't one to the browser's own player, which says what it says today", async () => {
    serve(new Uint8Array(4096));
    await openAt("Films/a.mkv", 0);
    expect(media().getAttribute("src")).toBe("/dl/Films/a.mkv");
    await refuse(4);
    expect(container.textContent).toContain("Matroska can carry any codec");
  });

  it("says that the network failed when the server goes away in the middle, and keeps its second", async () => {
    const server = serve(await makeFilm({ seconds: 3000, keyEvery: 5, bytes: 16384 }));
    await openAt("Films/a.mkv", 0);
    server.down = true;
    at = 2502;
    act(() => void media().dispatchEvent(new Event("seeking")));
    act(() => void media().dispatchEvent(new Event("timeupdate")));
    await rest();
    expect(container.textContent).toContain("a.mkv. A network error interrupted playback.");
    expect(media().hasAttribute("src")).toBe(false);
    expect(JSON.parse(state ?? "")).toEqual({ root: "home", path: "Films/a.mkv", second: 2502 });
  });

  it("keeps its play button at Play once it has failed, whatever is pressed", async () => {
    const server = serve(await makeFilm({ seconds: 20, keyEvery: 5 }));
    server.down = true;
    await openAt("Films/a.mkv", 0);
    await refuse(4);
    expect(container.textContent).toContain("a.mkv. This browser can't play this file format.");
    // An element with nothing to play still says that it plays when it is asked to.
    play.mockImplementationOnce(async () => void media().dispatchEvent(new Event("play")));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Play"]')?.click());
    expect(play).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[aria-label="Play"]')).not.toBeNull();
  });

  describe("whose sound can't be played", () => {
    const DTS = "This film's sound is DTS, which this browser can't play.";
    const status = () => container.querySelectorAll('[role="status"]');
    const said = () => [...status()].map((el) => el.textContent);
    let played: [number, number][];
    /** The browser adds what was played to `played`; a pause or a jump begins another range. */
    function playOn(from: number, to: number) {
      played.push([from, to]);
      at = to;
      act(() => void media().dispatchEvent(new Event("timeupdate")));
    }

    beforeEach(() => {
      played = [];
      vi.spyOn(HTMLMediaElement.prototype, "played", "get").mockImplementation(() => ({
        length: played.length,
        start: (i) => played[i][0],
        end: (i) => played[i][1],
      }));
    });

    it("says so by name, or without one when it has none", async () => {
      const films = [
        [{ sound: "dts" }, DTS],
        [{ sound: "truehd" }, "This film's sound is Dolby TrueHD, which this browser can't play."],
        [{ sound: "dts", dtsAs: "A_XYZ" }, "This browser can't play this film's sound."],
      ] as const;
      for (const [film, sentence] of films) {
        serve(await makeFilm({ seconds: 20, keyEvery: 10, ...film }));
        await openAt("Films/a.mkv", 0);
        expect(said()).toEqual([sentence]);
        act(() => root.unmount());
        root = createRoot(container);
      }
    });

    it("says nothing about a film without sound, or with one that plays", async () => {
      for (const sound of [undefined, "aac"] as const) {
        serve(await makeFilm({ seconds: 20, keyEvery: 10, sound }));
        await openAt("Films/a.mkv", 0);
        expect(media().getAttribute("src")).toBe("blob:film");
        expect(said()).toEqual([""]);
        act(() => root.unmount());
        root = createRoot(container);
      }
    });

    it("puts the sentence alone into a status that was there before it, so that it is read once", async () => {
      serve(await makeFilm({ seconds: 20, keyEvery: 10, sound: "dts" }));
      const answer = fetch;
      let letGo = () => {};
      const held = new Promise<void>((resolve) => (letGo = resolve));
      vi.stubGlobal("fetch", async (...asked: Parameters<typeof fetch>) => held.then(() => answer(...asked)));
      await openAt("Films/a.mkv", 0);
      const [before] = status();
      expect(said()).toEqual([""]);
      letGo();
      await rest();
      expect(said()).toEqual([DTS]);
      expect(status()[0]).toBe(before);
      expect(before.querySelector("button")).toBeNull();
    });

    it("takes it away after ten seconds of the film were played, whatever was paused or jumped over", async () => {
      serve(await makeFilm({ seconds: 300, keyEvery: 10, sound: "dts" }));
      await openAt("Films/a.mkv", 142);
      playOn(142, 148);
      act(() => void media().dispatchEvent(new Event("pause")));
      act(() => void media().dispatchEvent(new Event("play")));
      playOn(148, 149);
      playOn(200, 202.9);
      expect(said()).toEqual([DTS]);
      playOn(202.9, 203.1);
      expect(said()).toEqual([""]);
    });

    it("takes it away at once when it is closed, and says it again when the film is opened again", async () => {
      serve(await makeFilm({ seconds: 20, keyEvery: 10, sound: "dts" }));
      await openAt("Films/a.mkv", 0);
      const close = () => container.querySelector<HTMLButtonElement>('[aria-label="Close"]');
      act(() => close()?.click());
      expect(said()).toEqual([""]);
      expect(close()).toBeNull();
      await reload();
      await rest();
      expect(said()).toEqual([DTS]);
    });

    it("says it after the word about where the film goes on", async () => {
      serve(await makeFilm({ seconds: 300, keyEvery: 10, sound: "dts" }));
      localStorage.setItem("imbatranim:media-player:prefs", JSON.stringify({ resume: { "home:Films/a.mkv": 62 } }));
      opened = { root: "home", openPath: "Films/a.mkv" };
      await mount();
      await rest();
      Object.defineProperty(media(), "duration", { configurable: true, value: 300 });
      act(() => void media().dispatchEvent(new Event("loadedmetadata")));
      expect(container.textContent).toMatch(/Resumed at 1:02Start overThis film's sound is DTS/);
    });

    it("leaves the place to the message when the film fails", async () => {
      const server = serve(await makeFilm({ seconds: 3000, keyEvery: 5, bytes: 16384, sound: "dts" }));
      await openAt("Films/a.mkv", 0);
      expect(said()).toEqual([DTS]);
      server.down = true;
      at = 2502;
      act(() => void media().dispatchEvent(new Event("seeking")));
      await rest();
      expect(container.textContent).toContain("A network error interrupted playback.");
      expect(said()).toEqual([""]);
    });
  });
});
