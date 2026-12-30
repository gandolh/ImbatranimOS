// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { SystemProvider, useUnsavedGuard, type SystemHandle } from "@imbatranim/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { get, post, del } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), del: vi.fn() }));
vi.mock("../../lib/axios", () => ({
  api: { get, post, delete: del, put: () => Promise.resolve({ data: { written: 0 } }) },
}));

/** An app with a text that nobody saved: "type" writes it, "save" keeps it. */
function Editor({ build }: { build: string }) {
  const [text, setText] = useState("");
  const guard = useUnsavedGuard(text !== "", "Draft");
  return (
    <div data-editor={build}>
      <button onClick={() => setText("words")}>type</button>
      <button onClick={() => setText("")}>save</button>
      <output>{text}</output>
      {guard}
    </div>
  );
}
vi.mock("../../modules/marketplace/NativeAppHost", () => ({
  NativeAppHost: ({ app: { installed } }: { app: MarketplaceApp }) => <Editor build={installed?.buildId ?? ""} />,
}));

import { queryClient } from "../../lib/queryClient";
import { useAuthStore } from "../../modules/auth/store/authStore";
import { MarketplaceSettings } from "../../modules/settings/MarketplaceSettings";
import { WindowContainer } from "../components/window/WindowContainer";
import { restoreDesktop } from "../lib/leftDesktop";
import { markStartupRan } from "../lib/startup";
import { useWindowStore } from "../store/windowStore";
import { getEnabledApps } from "./enabledApps";
import { followInstalls, readApps } from "./followInstalls";
import { syncMarketplaceApps, type MarketplaceApp, type MarketplaceListing } from "./marketplace";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const system = {
  windowId: "settings",
  window: { isVisible: () => true },
  on: () => () => undefined,
  notify: vi.fn(),
} as unknown as SystemHandle;

function app(id: string, build: string | null, job: MarketplaceApp["job"] = null): MarketplaceApp {
  return {
    ...{ id, descriptorId: id, descriptorName: id, name: id, description: "", meta: [], type: "static" },
    ...{ icon: "package", capabilities: [], multiInstance: true, opens: [], minSystemVersion: 1 },
    window: { defaultSize: { w: 400, h: 300 }, minSize: { w: 200, h: 150 } },
    ...{ ref: "a", runtime: "native", job, server: { state: "stopped" } },
    installed: build === null ? null : { ref: "a", buildId: build, installedAt: 0, entryPath: build, missing: false },
  };
}
const list = (...apps: MarketplaceApp[]): MarketplaceListing => ({ apps, problems: [] });
const building = app("slow-clock", null, { state: "building" });
const LOST = new Error("Network Error");

type Answer = MarketplaceListing | Error | Promise<MarketplaceListing>;
/** What the server says to one request for the list after the other. The last one stays. */
let answers: Answer[];
const asked = () => get.mock.calls.filter(([path]) => path === "/marketplace").length;

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** Does something, and goes on once the page has drawn what came of it. */
async function then(what: () => unknown) {
  await act(async () => void what());
  await act(async () => vi.dynamicImportSettled());
  await wait(0);
}

/** An answer that comes when the test says so. */
function late() {
  let come!: (listing: MarketplaceListing) => void;
  const answer = new Promise<MarketplaceListing>((resolve) => (come = resolve));
  return { answer, come: (listing: MarketplaceListing) => then(() => come(listing)) };
}

const inStart = (id: string) => getEnabledApps().some((a) => a.id === id);
const buttons = (label: string, inside: ParentNode = document) =>
  [...inside.querySelectorAll("button")].filter((b) => b.textContent === label);
const press = (label: string) =>
  then(() => {
    const [first] = buttons(label);
    if (!first) throw new Error(`no button ${label}`);
    first.click();
  });
const read = () => then(() => readApps().catch(() => undefined));

let root: Root;
let container: HTMLDivElement;
let unfollow: () => void;

const render = (node: ReactNode) => then(() => root.render(node));
const openPane = () =>
  render(
    <SystemProvider system={system}>
      <QueryClientProvider client={queryClient}>
        <MarketplaceSettings />
      </QueryClientProvider>
    </SystemProvider>,
  );
const closePane = () => render(null);

async function showTab() {
  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  await then(() => document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  answers = [list(app("slow-clock", null))];
  get.mockImplementation(async () => {
    const answer = await (answers.length > 1 ? answers.shift() : answers[0]);
    if (answer instanceof Error) throw answer;
    return { data: answer };
  });
  post.mockResolvedValue({ data: {} });
  del.mockResolvedValue({ data: {} });
  queryClient.clear();
  localStorage.clear();
  useAuthStore.setState({ authenticated: true, everAuthenticated: true, locked: false });
  useWindowStore.setState({ windows: [], closeGuards: {}, pendingCloses: new Set(), nextZIndex: 1 });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  unfollow = followInstalls();
});

afterEach(() => {
  act(() => root.unmount());
  unfollow();
  container.remove();
  useWindowStore.setState({ windows: [] });
  syncMarketplaceApps([]);
  vi.useRealTimers();
});

describe("an install", () => {
  /** The next look finds it building, the one after that installed. Then a minute passes. */
  async function toItsEnd() {
    const before = asked();
    answers = [list(building), list(app("slow-clock", "b1"))];
    await wait(2000);
    const during = inStart("slow-clock");
    await wait(2000);
    const after = inStart("slow-clock");
    const looks = asked() - before;
    await wait(60_000);
    return { during, after, looks, later: asked() - before - looks };
  }
  const IN_START = { during: false, after: true, looks: 2, later: 0 };

  it("puts its app in Start with Settings closed, and nothing is asked after that", async () => {
    await openPane();
    answers = [list(building)];
    await press("Install");
    expect(post).toHaveBeenCalledWith("/marketplace/apps/slow-clock/install");
    await closePane();
    expect(await toItsEnd()).toEqual(IN_START);
  });

  it("does so when Settings closed before the server had answered the press", async () => {
    await openPane();
    let accept!: () => void;
    post.mockReturnValueOnce(new Promise((resolve) => (accept = () => resolve({ data: {} }))));
    answers = [list(building)];
    await press("Install");
    await closePane();
    expect(asked()).toBe(1);
    await then(accept);
    expect(asked()).toBe(2);
    expect(await toItsEnd()).toEqual(IN_START);
  });

  it("does so when it was running before the page loaded, with Settings never open", async () => {
    answers = [list(building)];
    await read();
    expect(await toItsEnd()).toEqual(IN_START);
  });

  it("is followed through a list that can't be read", async () => {
    answers = [list(building), LOST, LOST, list(app("slow-clock", "b1"))];
    await read();
    await wait(4000);
    expect([asked(), inStart("slow-clock")]).toEqual([3, false]);
    await wait(2000);
    expect([asked(), inStart("slow-clock")]).toEqual([4, true]);
  });

  it("is followed although the page's first list, or the one after the press, couldn't be read", async () => {
    answers = [LOST, list(app("slow-clock", null))];
    await read();
    await openPane();
    await wait(10_000);
    const before = asked();

    answers = [LOST, list(building), list(app("slow-clock", "b1"))];
    await press("Install");
    await closePane();
    await wait(4000);
    expect([asked() - before, inStart("slow-clock")]).toEqual([3, true]);
  });

  it("isn't asked about under the cover screen, and is again after it", async () => {
    answers = [list(building)];
    await read();
    act(() => useAuthStore.getState().lock());
    await wait(60_000);
    expect(asked()).toBe(1);
    act(() => useAuthStore.getState().unlock());
    expect(await toItsEnd()).toEqual(IN_START);
  });

  it("is asked about once every two seconds with the pane open too, which shows what the tab read", async () => {
    answers = [list(building)];
    await read();
    await wait(1000);
    await openPane();
    expect(asked()).toBe(2);
    expect(container.textContent).toContain("Building…");
    for (const looks of [1, 2, 3, 4, 5]) {
      await wait(2000);
      expect(asked()).toBe(2 + looks);
    }
    answers = [list(app("slow-clock", "b1"))];
    await wait(2010);
    expect(container.textContent).toContain("Installed · a");
  });

  it("is followed when a list from before the press answers last and knows of none", async () => {
    await openPane();
    const old = late();
    answers = [old.answer, LOST, list(building)];
    await showTab();
    await press("Install");
    await old.come(list(app("slow-clock", null)));
    await closePane();
    await wait(2000);
    expect(await toItsEnd()).toEqual(IN_START);
  });

  it("is asked about in a browser that calls itself offline: the server may be on the same machine", async () => {
    onlineManager.setOnline(false);
    answers = [list(building)];
    await read();
    expect(await toItsEnd()).toEqual(IN_START);
    onlineManager.setOnline(true);
  });

  it("isn't asked about once the desktop is gone", async () => {
    answers = [list(building)];
    await read();
    unfollow();
    await wait(60_000);
    await showTab();
    expect(asked()).toBe(1);
  });
});

describe("the pane while the server doesn't answer", () => {
  it("keeps saying so between two tries, and then has the list", async () => {
    answers = [LOST];
    await openPane();
    expect(container.textContent).toBe("No reply from the server. Try again.");
    const slow = late();
    answers = [slow.answer];
    await wait(2010);
    expect(container.textContent).toBe("No reply from the server. Try again.");
    await slow.come(list(app("slow-clock", null)));
    expect(container.textContent).toContain("Not installed");
  });
});

describe("a later list", () => {
  /** Whether "Unknown app" was on the screen at any moment. */
  let unknown: boolean;
  let observer: MutationObserver;
  const PLACES = JSON.stringify([["slow-clock", { position: { x: 1, y: 2 } }]]);
  const places = () => localStorage.getItem("imbatranimos:window-places:v1");
  const open = async (id: string) => {
    const size = { width: 400, height: 300 };
    let windowId = "";
    await then(() => (windowId = useWindowStore.getState().openWindow(id, id, size, size)));
    return windowId;
  };
  const close = (id: string) => then(() => useWindowStore.getState().closeWindow(id));
  const windows = () => useWindowStore.getState().windows.map((w) => w.appId);
  const texts = () => [...document.querySelectorAll("[data-editor] output")].map((o) => o.textContent);
  const builds = () => [...document.querySelectorAll("[data-editor]")].map((e) => e.getAttribute("data-editor"));
  const pressIn = (build: string, label: string) =>
    then(() => buttons(label, document.querySelector(`[data-editor=${build}]`) ?? undefined)[0].click());
  const question = () => document.body.textContent.includes("Draft has unsaved changes");

  beforeEach(async () => {
    localStorage.setItem("imbatranimos:window-places:v1", PLACES);
    unknown = false;
    observer = new MutationObserver(() => (unknown ||= document.body.textContent.includes("Unknown app")));
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    markStartupRan();
    await restoreDesktop();
    await render(<WindowContainer />);
    answers = [list(app("slow-clock", "b1"), app("orbits", "o1"))];
    await read();
  });

  afterEach(async () => {
    await wait(0);
    observer.disconnect();
    expect(unknown).toBe(false);
  });

  it("closes the window of an app that another tab uninstalled, and Start loses the app", async () => {
    await open("slow-clock");
    await open("orbits");
    expect(texts()).toEqual(["", ""]);
    answers = [list(app("slow-clock", null), app("orbits", "o1"))];
    await wait(60_000);
    expect(windows()).toEqual(["slow-clock", "orbits"]);

    await showTab();
    expect(windows()).toEqual(["orbits"]);
    expect([inStart("slow-clock"), inStart("orbits")]).toEqual([false, true]);
    expect(places()).toBe(PLACES);
  });

  it("has an app that another tab installed", async () => {
    answers = [list(app("slow-clock", "b1"), app("orbits", "o1"), app("tides", "t1"))];
    await showTab();
    expect(inStart("tides")).toBe(true);
  });

  it("under the cover screen waits until the cover is gone", async () => {
    await open("slow-clock");
    act(() => useAuthStore.getState().lock());
    answers = [list(app("slow-clock", null))];
    await showTab();
    await wait(60_000);
    expect([asked(), windows().length]).toEqual([1, 1]);
    act(() => useAuthStore.getState().unlock());
    await wait(2000);
    expect([asked(), windows().length]).toEqual([2, 0]);
  });

  it("asks about unsaved work once, Cancel leaves the app running, and it goes with its last window", async () => {
    const [draft] = [await open("slow-clock"), await open("slow-clock")];
    await press("type");
    expect(texts()).toEqual(["words", ""]);
    answers = [list(app("slow-clock", null))];
    await showTab();
    expect(windows()).toEqual(["slow-clock"]);
    expect(question()).toBe(true);
    await press("Cancel");
    expect([question(), texts(), inStart("slow-clock")]).toEqual([false, ["words"], true]);

    await showTab();
    await showTab();
    expect([question(), texts()]).toEqual([false, ["words"]]);

    await press("save");
    await close(draft);
    expect([windows(), inStart("slow-clock")]).toEqual([[], false]);
  });

  it("asks again when the app was installed and uninstalled once more", async () => {
    await open("slow-clock");
    await press("type");
    answers = [list(app("slow-clock", null))];
    await showTab();
    await press("Cancel");
    answers = [list(app("slow-clock", "b1")), list(app("slow-clock", null))];
    await showTab();
    expect(question()).toBe(false);
    await showTab();
    expect(question()).toBe(true);
    await press("Close without saving");
    expect([windows(), inStart("slow-clock"), places()]).toEqual([[], false, PLACES]);
  });

  it("with a problem that could be about the app leaves its window, and the app in it", async () => {
    const id = await open("slow-clock");
    await press("type");
    answers = [{ ...list(app("orbits", "o1")), problems: [{ file: "clock.json", problem: "not JSON" }] }];
    await showTab();
    expect([windows(), question(), texts(), inStart("slow-clock")]).toEqual([["slow-clock"], false, ["words"], true]);
    await press("save");
    await close(id);
    expect(inStart("slow-clock")).toBe(false);
  });

  it("that was asked for before a newer one takes nothing back", async () => {
    const old = late();
    answers = [old.answer, list(app("slow-clock", "b1"), app("orbits", "o1"), app("tides", "t1"))];
    await read();
    await read();
    await open("tides");
    await press("type");
    await old.come(list(app("slow-clock", "b1")));
    expect([windows(), question(), texts()]).toEqual([["tides"], false, ["words"]]);
    expect([inStart("tides"), inStart("orbits")]).toEqual([true, true]);
  });

  it("with another app in it leaves an open one as it is", async () => {
    await open("slow-clock");
    await press("type");
    answers = [list(app("slow-clock", "b1"), app("tides", "t1"))];
    await showTab();
    expect([inStart("tides"), texts()]).toEqual([true, ["words"]]);
  });

  it("with a new build waits for the window that holds unsaved work, and for no other", async () => {
    await open("orbits");
    const id = await open("slow-clock");
    await pressIn("b1", "type");
    answers = [list(app("slow-clock", "b2"), app("orbits", "o2"))];
    await showTab();
    expect([builds(), texts()]).toEqual([
      ["o2", "b1"],
      ["", "words"],
    ]);

    await pressIn("b1", "save");
    await close(id);
    await open("slow-clock");
    expect(builds()).toEqual(["o2", "b2"]);
  });
});
