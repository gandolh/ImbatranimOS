// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../../lib/axios", () => ({ api: { get, post } }));

import { useAppearanceStore } from "../../shared/store/appearanceStore";
import { useAuthStore } from "../auth/store/authStore";
import { downloadIconTheme, iconThemesQuery, useIconDownload } from "./iconDownload";

const FLUENT = ["Fluent", "Fluent-dark", "Fluent-light"].map((id) => ({ id, name: id }));
const RUNNING = { id: 31, state: "running", log: "$ nix profile add\n", error: null };

/** What the backend answers, or "lost" for a request that gets no answer. */
let themes: { id: string; name: string }[] | "lost";
let job: unknown;
let client: QueryClient;

const asked = (path: string) => get.mock.calls.filter(([p]) => p === path).length;
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const icons = () => useAppearanceStore.getState().icons;
const answer = (data: unknown) => (data === "lost" ? Promise.reject(new Error("Network Error")) : { data });

/** Clicks Fluent; the server starts job 31. */
async function start() {
  void downloadIconTheme("fluent", client);
  await pass(0);
  expect(useIconDownload.getState().downloading).toBe("fluent");
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  themes = [];
  job = RUNNING;
  get.mockImplementation(async (path: string) =>
    answer(path === "/linux-apps/icon-themes" ? themes : job === "lost" ? "lost" : { job }),
  );
  post.mockResolvedValue({ data: RUNNING });
  client = new QueryClient();
  useAppearanceStore.setState({ icons: "imbatranimos" });
  useIconDownload.setState({ downloading: null, progress: null, failure: null });
});

afterEach(() => {
  useAuthStore.setState({ locked: false });
  vi.useRealTimers();
});

describe("the download of an icon theme", () => {
  it("asks for its job once a second while it runs, and never after its end", async () => {
    await start();
    await pass(10_000);
    expect(asked("/linux-apps/job")).toBe(10);
    job = { ...RUNNING, state: "done" };
    themes = FLUENT;
    await pass(1000);
    expect([icons(), useIconDownload.getState()]).toEqual([
      "fluent",
      { downloading: null, progress: null, failure: null },
    ]);
    await pass(60_000);
    expect(asked("/linux-apps/job")).toBe(11);
  });

  it("takes a lost connection for neither its end nor its failure", async () => {
    await start();
    job = "lost";
    await pass(3000);
    job = { ...RUNNING, state: "done" };
    themes = "lost";
    await pass(3000);
    expect([icons(), useIconDownload.getState().downloading, useIconDownload.getState().failure]).toEqual([
      "imbatranimos",
      "fluent",
      null,
    ]);
    themes = FLUENT;
    await pass(1000);
    expect([icons(), useIconDownload.getState().downloading]).toEqual(["fluent", null]);
  });

  it("goes by the installed themes when another job came after it", async () => {
    await start();
    job = { ...RUNNING, id: 32 };
    themes = FLUENT;
    await pass(1000);
    expect([icons(), useIconDownload.getState().downloading]).toEqual(["fluent", null]);
  });

  it("failed when the server knows no job any more and the theme isn't there", async () => {
    await start();
    job = null;
    await pass(1000);
    expect([icons(), useIconDownload.getState()]).toEqual([
      "imbatranimos",
      {
        downloading: null,
        progress: null,
        failure: "Fluent was not downloaded: No reply from the server. Try again.",
      },
    ]);
  });

  it("waits under the cover screen without a request, and is applied after it", async () => {
    await start();
    useAuthStore.setState({ locked: true });
    job = { ...RUNNING, state: "done" };
    themes = FLUENT;
    await pass(30_000);
    expect([asked("/linux-apps/job"), icons()]).toEqual([0, "imbatranimos"]);
    useAuthStore.setState({ locked: false });
    await pass(1000);
    expect(icons()).toBe("fluent");
  });

  it("doesn't take a list of themes that was asked for before its end", async () => {
    await start();
    let old = (_: unknown) => {};
    get.mockImplementationOnce(() => new Promise((resolve) => (old = resolve)));
    void client.fetchQuery(iconThemesQuery).catch(() => undefined);
    job = { ...RUNNING, state: "done" };
    themes = FLUENT;
    await pass(1000);
    old({ data: [] });
    await pass(0);
    expect(icons()).toBe("fluent");
    expect(client.getQueryData(iconThemesQuery.queryKey)).toEqual(FLUENT);
  });

  it("has the list of Linux apps and the store's size read again", async () => {
    const lists = [
      ["linux-apps", "installed"],
      ["linux-apps", "store"],
    ];
    for (const key of lists) client.setQueryData(key, []);
    await start();
    job = { ...RUNNING, state: "done" };
    themes = FLUENT;
    await pass(1000);
    expect(lists.map((key) => client.getQueryState(key)?.isInvalidated)).toEqual([true, true]);
  });
});
