// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOpenedFilesForTest, SystemProvider, type SystemHandle } from "@imbatranim/ui";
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
