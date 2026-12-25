// @vitest-environment jsdom
import { StrictMode, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../../lib/axios", () => ({
  api: {
    get,
    post,
    put: () => Promise.resolve({ data: {} }),
    delete: () => Promise.resolve({ data: null }),
  },
}));

import { useAppearanceStore } from "../../shared/store/appearanceStore";
import { useWallpaperStore } from "../../shared/store/wallpaperStore";
import { AppearanceSettings } from "./AppearanceSettings";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

const system = {
  windowId: "settings",
  window: { isVisible: () => true },
  on: () => () => undefined,
} as unknown as SystemHandle;

/** What the backend answers: the installed icon themes, by folder, and the last job. */
let themes: { id: string; name: string }[];
let job: unknown;

const FLUENT = ["Fluent", "Fluent-dark", "Fluent-light"].map((id) => ({ id, name: id }));

let client: QueryClient;

function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <SystemProvider system={system}>
        <QueryClientProvider client={client}>
          <AppearanceSettings />
        </QueryClientProvider>
      </SystemProvider>,
    ),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  themes = [];
  job = null;
  get.mockImplementation((path: string) =>
    Promise.resolve({ data: path === "/linux-apps/icon-themes" ? themes : path === "/linux-apps/job" ? { job } : {} }),
  );
  post.mockResolvedValue({ data: {} });
  useAppearanceStore.setState({
    theme: "apricot",
    mode: "light",
    modePreference: "light",
    accents: { apricot: "sky", classic: "cobalt" },
    icons: "imbatranimos",
  });
  useWallpaperStore.setState({ wallpapers: { apricot: "plain", classic: "grid" } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  show();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

function group(name: string): HTMLElement {
  const groups = [...host.querySelectorAll<HTMLElement>('[role="radiogroup"]')];
  const found = groups.find(
    (g) => document.getElementById(g.getAttribute("aria-labelledby") ?? "")?.textContent === name,
  );
  if (!found) throw new Error(`no radio group labelled ${name}`);
  return found;
}

function radios(g: HTMLElement): HTMLElement[] {
  return [...g.querySelectorAll<HTMLElement>('[role="radio"]')];
}

function checked(g: HTMLElement): string[] {
  return radios(g)
    .filter((r) => r.getAttribute("aria-checked") === "true")
    .map((r) => r.getAttribute("aria-label") ?? r.textContent ?? "");
}

async function key(el: Element, k: string) {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
  });
}

describe("Appearance", () => {
  it("reads Theme, Mode, Accent, Wallpaper, Icons, in that order", () => {
    const labels = [...host.querySelectorAll('[role="radiogroup"]')].map(
      (g) => document.getElementById(g.getAttribute("aria-labelledby") ?? "")?.textContent,
    );
    expect(labels).toEqual(["Theme", "Mode", "Accent", "Wallpaper", "Icons"]);
  });

  it("names each theme card and marks the current one", () => {
    const cards = radios(group("Theme"));
    expect(cards.map((c) => c.getAttribute("aria-label"))).toEqual(["Apricot theme", "Classic theme"]);
    expect(checked(group("Theme"))).toEqual(["Apricot theme"]);
  });

  it("draws each card under its own theme and the current mode", () => {
    const scopes = [...host.querySelectorAll("[data-os-theme]")];
    expect(scopes.map((s) => [s.getAttribute("data-os-theme"), s.getAttribute("data-theme")])).toEqual([
      ["apricot", "light"],
      ["classic", "light"],
    ]);
  });

  it("puts only the chosen option of each group in the Tab order", () => {
    for (const name of ["Theme", "Mode", "Accent", "Wallpaper", "Icons"]) {
      const tabbable = radios(group(name)).filter((r) => r.tabIndex === 0);
      expect(tabbable, name).toHaveLength(1);
      expect(tabbable[0].getAttribute("aria-checked"), name).toBe("true");
    }
  });

  it("moves and chooses with the arrow keys (the choice is kept on the device), and on click", async () => {
    const cards = radios(group("Theme"));
    act(() => cards[0].focus());
    await key(cards[0], "ArrowRight");
    expect(document.activeElement).toBe(cards[1]);
    expect(useAppearanceStore.getState().theme).toBe("classic");

    await key(cards[1], "ArrowLeft");
    expect(document.activeElement).toBe(cards[0]);
    expect(useAppearanceStore.getState().theme).toBe("apricot");

    act(() => cards[1].click());
    expect(useAppearanceStore.getState().theme).toBe("classic");
  });

  it("draws the Mode and Accent cards at least 44 px tall on a touch-only screen", () => {
    const TOUCH = "[@media(hover:none)_and_(pointer:coarse)]:";
    for (const name of ["Mode", "Accent"]) {
      for (const card of radios(group(name))) {
        expect((card.getAttribute("class") ?? "").split(/\s+/), name).toContain(`${TOUCH}min-h-target`);
      }
    }
  });

  it("lists the chosen theme's own accents and wallpapers, with its saved choices", () => {
    expect(checked(group("Accent"))).toEqual(["Sky"]);
    expect(checked(group("Wallpaper"))).toEqual(["Plain"]);

    act(() => radios(group("Theme"))[1].click());

    expect(radios(group("Accent")).map((r) => r.textContent)).toEqual([
      "Crimson",
      "Cobalt",
      "Emerald",
      "Signal Orange",
    ]);
    expect(checked(group("Accent"))).toEqual(["Cobalt"]);
    expect(checked(group("Wallpaper"))).toEqual(["Grid"]);
  });

  it("switches the mode", () => {
    act(() => radios(group("Mode"))[1].click());
    expect(useAppearanceStore.getState().mode).toBe("dark");
    expect(checked(group("Mode"))).toEqual(["Dark"]);
  });

  it("offers Light, Dark and System, and System is chosen without painting 'system'", () => {
    expect(radios(group("Mode")).map((r) => r.textContent)).toEqual(["Light", "Dark", "System"]);
    act(() => radios(group("Mode"))[2].click());
    expect(useAppearanceStore.getState().modePreference).toBe("system");
    expect(checked(group("Mode"))).toEqual(["System"]);
    expect(["light", "dark"]).toContain(useAppearanceStore.getState().mode);
  });
});

describe("Appearance → Icons", () => {
  const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(20)));
  const second = () => act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
  const card = (name: string) => {
    const found = radios(group("Icons")).find((r) => r.textContent?.startsWith(name));
    if (!found) throw new Error(`no icon set named ${name}`);
    return found;
  };
  const chosen = () =>
    radios(group("Icons"))
      .filter((r) => r.getAttribute("aria-checked") === "true")
      .map((r) => r.textContent);
  const sample = (name: string) =>
    [...card(name).querySelectorAll("img")].map((i) => i.getAttribute("src")?.replace(window.location.origin, ""));
  /** The pane again, under fake timers, with these themes installed. */
  const open = async (installed: { id: string; name: string }[] = []) => {
    themes = installed;
    root = createRoot(host);
    show();
    await settle();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    act(() => root.unmount());
  });

  it("offers our own set, chosen, and two themes with their download sizes before a click", async () => {
    await open();
    expect(radios(group("Icons")).map((r) => r.textContent)).toEqual([
      "ImbatranimOSBuilt in",
      "FluentDownloads 4.3 MB",
      "WhiteSurDownloads 4.9 MB",
    ]);
    expect(chosen()).toEqual(["ImbatranimOSBuilt in"]);
    expect(card("ImbatranimOS").querySelector('[aria-hidden="true"]')?.querySelectorAll(":scope > svg")).toHaveLength(
      3,
    );
    expect(host.querySelectorAll("img")).toHaveLength(0);
  });

  it("applies a theme that is installed at once, and shows its icons in the mode that is painted", async () => {
    await open(FLUENT);
    expect(card("Fluent").textContent).toBe("FluentDownloaded");
    expect(sample("Fluent")).toEqual([
      "/api/linux-apps/theme-icon?theme=Fluent-light&names=utilities-terminal%2Cterminal",
      "/api/linux-apps/theme-icon?theme=Fluent-light&names=system-file-manager%2Cfile-manager",
      "/api/linux-apps/theme-icon?theme=Fluent-light&names=web-browser%2Cinternet-web-browser",
    ]);

    await act(async () => card("Fluent").click());
    expect(post).not.toHaveBeenCalled();
    expect(useAppearanceStore.getState().icons).toBe("fluent");
    expect(chosen()).toEqual(["FluentDownloaded"]);

    act(() => useAppearanceStore.getState().setMode("dark"));
    expect(sample("Fluent")[0]).toBe(
      "/api/linux-apps/theme-icon?theme=Fluent-dark&names=utilities-terminal%2Cterminal",
    );
  });

  it("downloads a theme through the install job, shows its progress, and applies it when the job ends", async () => {
    await open();
    const running = {
      id: 7,
      state: "running",
      log: "$ nix profile add --priority 8 nixpkgs#fluent-icon-theme\n",
      error: null,
    };
    post.mockResolvedValue({ data: running });
    job = running;
    await act(async () => card("Fluent").click());
    await settle();

    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toBe("/linux-apps/install");
    expect(post.mock.calls[0][1]).toMatchObject({ attr: "fluent-icon-theme" });
    expect(card("Fluent").textContent).toBe("FluentDownloading…");
    expect(host.querySelector('[role="status"]')?.textContent).toBe(
      "Downloading Fluent. The icons change when it is here.$ nix profile add --priority 8 nixpkgs#fluent-icon-theme",
    );
    expect(useAppearanceStore.getState().icons).toBe("imbatranimos");

    job = {
      ...running,
      log:
        running.log + "copying path '/nix/store/abc-fluent-icon-theme-2025-08-21' from 'https://cache.nixos.org'...\n",
    };
    await second();
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      "copying path '/nix/store/abc-fluent-icon-theme-2025-08-21' from 'https://cache.nixos.org'...",
    );
    expect(useAppearanceStore.getState().icons).toBe("imbatranimos");

    await act(async () => card("WhiteSur").click());
    expect(post).toHaveBeenCalledTimes(1);

    job = { ...running, state: "done" };
    themes = FLUENT;
    await second();
    expect(useAppearanceStore.getState().icons).toBe("fluent");
    expect(chosen()).toEqual(["FluentDownloaded"]);
    expect(host.querySelector('[role="status"]')).toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("leaves the old choice when the download fails, and says why", async () => {
    await open(FLUENT);
    await act(async () => card("Fluent").click());
    expect(useAppearanceStore.getState().icons).toBe("fluent");

    const running = {
      id: 9,
      state: "running",
      log: "$ nix profile add --priority 9 nixpkgs#whitesur-icon-theme\n",
      error: null,
    };
    post.mockResolvedValue({ data: running });
    job = running;
    await act(async () => card("WhiteSur").click());
    await settle();
    job = {
      ...running,
      state: "failed",
      error: "nix exited with 1",
      log:
        running.log +
        "error:\n       … while fetching the input\n       error: unable to download 'https://cache.nixos.org/nar/x.nar.xz': Could not resolve hostname (6)\n",
    };
    await second();

    expect(useAppearanceStore.getState().icons).toBe("fluent");
    expect(chosen()).toEqual(["FluentDownloaded"]);
    expect(card("WhiteSur").textContent).toBe("WhiteSurDownloads 4.9 MB");
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      "WhiteSur was not downloaded: unable to download 'https://cache.nixos.org/nar/x.nar.xz': Could not resolve hostname (6)",
    );
  });

  it("goes back to our own set when Linux apps removed the chosen theme, in a job nobody saw running", async () => {
    await open(FLUENT);
    await act(async () => card("Fluent").click());
    expect(chosen()).toEqual(["FluentDownloaded"]);

    themes = [];
    act(() => {
      client.setQueryData(["linux-apps", "job"], { id: 12, state: "done", log: "", error: null });
    });
    await settle();

    expect(useAppearanceStore.getState().icons).toBe("imbatranimos");
    expect(chosen()).toEqual(["ImbatranimOSBuilt in"]);
    expect(card("Fluent").textContent).toBe("FluentDownloads 4.3 MB");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("keeps the chosen theme when another job ends and the theme is still there", async () => {
    await open(FLUENT);
    await act(async () => card("Fluent").click());

    act(() => {
      client.setQueryData(["linux-apps", "job"], { id: 13, state: "failed", log: "", error: "nix exited with 1" });
    });
    await settle();

    expect(useAppearanceStore.getState().icons).toBe("fluent");
    expect(chosen()).toEqual(["FluentDownloaded"]);
  });

  it("says the backend's own sentence when it refuses to start a download", async () => {
    await open();
    post.mockRejectedValue({
      response: { status: 409, data: { message: "Another install or removal is running. Wait for it to finish." } },
    });
    await act(async () => card("WhiteSur").click());
    await settle();

    expect(useAppearanceStore.getState().icons).toBe("imbatranimos");
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      "WhiteSur was not downloaded: Another install or removal is running. Wait for it to finish.",
    );
    expect(card("WhiteSur").textContent).toBe("WhiteSurDownloads 4.9 MB");
  });

  describe("with Settings closed during a download", () => {
    const RUNNING = {
      id: 21,
      state: "running",
      log: "$ nix profile add --priority 8 nixpkgs#fluent-icon-theme\n",
      error: null,
    };
    const close = () => act(() => root.unmount());
    const asked = () => get.mock.calls.filter(([path]) => path === "/linux-apps/job").length;
    /** Settings again in the same tab, mounted twice over as the dev server does. */
    const openAgain = async () => {
      root = createRoot(host);
      act(() =>
        root.render(
          <StrictMode>
            <SystemProvider system={system}>
              <QueryClientProvider client={client}>
                <AppearanceSettings />
              </QueryClientProvider>
            </SystemProvider>
          </StrictMode>,
        ),
      );
      await settle();
    };
    const start = async () => {
      await open();
      post.mockResolvedValue({ data: RUNNING });
      job = RUNNING;
      await act(async () => card("Fluent").click());
      await settle();
    };

    it("applies the set when it arrives, and asks for the job no more", async () => {
      await start();
      close();
      await second();
      expect(useAppearanceStore.getState().icons).toBe("imbatranimos");
      expect(asked()).toBeGreaterThan(0);

      job = { ...RUNNING, state: "done" };
      themes = FLUENT;
      await second();
      expect(useAppearanceStore.getState().icons).toBe("fluent");

      const before = asked();
      await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
      expect(asked()).toBe(before);
    });

    it("applies the set also when Settings is closed before the server has answered the click", async () => {
      await open();
      let answer = (_: unknown) => {};
      post.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await act(async () => card("Fluent").click());
      close();
      answer({ data: RUNNING });
      job = { ...RUNNING, state: "done" };
      themes = FLUENT;
      await settle();
      await second();
      expect(useAppearanceStore.getState().icons).toBe("fluent");
    });

    it("says that the set is downloading when Settings is opened again", async () => {
      await start();
      close();
      await openAgain();
      expect(card("Fluent").textContent).toBe("FluentDownloading…");
      expect(host.querySelector('[role="status"]')?.textContent).toBe(
        "Downloading Fluent. The icons change when it is here.$ nix profile add --priority 8 nixpkgs#fluent-icon-theme",
      );
      await act(async () => card("WhiteSur").click());
      expect(post).toHaveBeenCalledTimes(1);

      job = { ...RUNNING, state: "done" };
      themes = FLUENT;
      await second();
      expect(chosen()).toEqual(["FluentDownloaded"]);
      expect(host.querySelector('[role="status"]')).toBeNull();
    });

    it("says why a download failed when Settings is opened again, and not a second time", async () => {
      await start();
      close();
      job = {
        ...RUNNING,
        state: "failed",
        error: "nix exited with 1",
        log: RUNNING.log + "error: unable to download 'https://cache.nixos.org/nar/x.nar.xz'\n",
      };
      await second();
      await openAgain();
      expect(chosen()).toEqual(["ImbatranimOSBuilt in"]);
      expect(host.querySelector('[role="status"]')).toBeNull();
      expect(host.querySelector('[role="alert"]')?.textContent).toBe(
        "Fluent was not downloaded: unable to download 'https://cache.nixos.org/nar/x.nar.xz'",
      );
      close();
      await settle();
      await openAgain();
      expect(host.querySelector('[role="alert"]')).toBeNull();
    });
  });
});
