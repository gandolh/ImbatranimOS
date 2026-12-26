// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

const post = vi.fn(() => Promise.resolve({ data: { pid: 1 } }));
const get = vi.fn((_url: string, _config?: unknown) => Promise.resolve({ data: [] as unknown }));
vi.mock("../../lib/axios", () => ({ api: { post, get } }));

const {
  syncLinuxLaunchers,
  isLinuxLauncher,
  linuxLauncherActions,
  launchLinuxApp,
  reloadLinuxLaunchers,
  linuxAppsOpening,
  linuxOpenedKeys,
} = await import("./launchers");
const { launchOf } = await import("./launches");
const { APP_REGISTRY } = await import("../../manifest");
const { useAppearanceStore } = await import("../../shared/store/appearanceStore");
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { openApp } = await import("../../shared/intents/openApp");
const { useWindowStore } = await import("../../shared/store/windowStore");
const { DesktopIcon } = await import("../../shared/components/desktop/DesktopIcon");

/** The form the backend takes. */
const LAUNCH_ID = expect.stringMatching(/^[A-Za-z0-9-]{8,64}$/);

describe("Start's Linux entries", () => {
  afterEach(async () => {
    useAppearanceStore.setState({ icons: "imbatranimos", mode: "light" });
    // A change of the icon theme reads the launchers again by itself: let that read end inside its own test.
    await new Promise((r) => setTimeout(r, 0));
    syncLinuxLaunchers([]);
    post.mockClear();
    get.mockReset();
    get.mockImplementation(() => Promise.resolve({ data: [] }));
  });

  it("join the app registry under linux:<id>, and leave it again", () => {
    const before = APP_REGISTRY.length;
    syncLinuxLaunchers([{ id: "firefox", name: "Firefox", comment: "Web browser", hasIcon: true }]);
    expect(APP_REGISTRY.length).toBe(before + 1);
    expect(APP_REGISTRY.find((a) => a.id === "linux:firefox")).toMatchObject({ name: "Firefox" });
    expect(isLinuxLauncher("linux:firefox")).toBe(true);
    syncLinuxLaunchers([]);
    expect(APP_REGISTRY.length).toBe(before);
    expect(isLinuxLauncher("linux:firefox")).toBe(false);
  });

  it("start the program in this tab's session instead of opening a window", () => {
    syncLinuxLaunchers([{ id: "gimp", name: "GIMP", comment: "", hasIcon: false }]);
    const windows = useWindowStore.getState().windows.length;
    expect(openApp("linux:gimp")).toBe("");
    expect(useWindowStore.getState().windows.length).toBe(windows);
    expect(post).toHaveBeenCalledWith(
      "/linux-apps/launchers/gimp/launch",
      expect.objectContaining({ session: expect.any(String) }),
    );
  });

  it("ask for the entries in the browser's languages", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["ro-RO", "ro", "en"]);
    await reloadLinuxLaunchers();
    expect(get).toHaveBeenCalledWith("/linux-apps/launchers", {
      params: { languages: "ro-RO,ro,en" },
    });
  });

  it("ask under the chosen icon theme, in the variant of the mode, and draw each icon from it", async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve({
        data:
          url === "/linux-apps/icon-themes"
            ? [{ id: "Fluent-light" }, { id: "Fluent-dark" }]
            : [{ id: "firefox", name: "Firefox", comment: "", hasIcon: true }],
      }),
    );
    useAppearanceStore.setState({ icons: "fluent", mode: "dark" });
    get.mockClear();
    await reloadLinuxLaunchers();
    expect(get).toHaveBeenCalledWith("/linux-apps/launchers", {
      params: { languages: navigator.languages.join(","), theme: "Fluent-dark" },
    });

    const Icon = APP_REGISTRY.find((a) => a.id === "linux:firefox")!.icon;
    const host = document.createElement("div");
    const root = createRoot(host);
    const src = () => host.querySelector("img")?.getAttribute("src")?.replace(window.location.origin, "");
    act(() => root.render(createElement(Icon, { size: 20 })));
    expect(src()).toBe("/api/linux-apps/launchers/firefox/icon?theme=Fluent-dark");
    act(() => {
      useAppearanceStore.setState({ icons: "imbatranimos" });
    });
    expect(src()).toBe("/api/linux-apps/launchers/firefox/icon");
    act(() => root.unmount());
  });

  it("fill the desktop's tile with an app's own icon, and keep the line icon on the tile for an app without one", () => {
    syncLinuxLaunchers([
      { id: "firefox", name: "Firefox", comment: "", hasIcon: true },
      { id: "field-notes", name: "Field Notes", comment: "", hasIcon: false },
    ]);
    const host = document.createElement("div");
    const root = createRoot(host);
    const onDesktop = (appId: string) => {
      const app = APP_REGISTRY.find((a) => a.id === appId)!;
      const props = { label: app.name, icon: app.icon, selected: false, position: { x: 0, y: 0 } };
      const rest = { bounds: { width: 800, height: 600 }, onOpen() {}, onSelect() {}, onContextMenu() {} };
      act(() => root.render(createElement(DesktopIcon, { ...props, ...rest, onPositionChange() {} })));
      return [...host.querySelectorAll("img, svg")].map((el) => [el.tagName, el.getAttribute("width")]);
    };
    expect(onDesktop("linux:firefox")).toEqual([["IMG", "40"]]);
    // The frame around a picture so marked has no tile, no shadow and clips nothing.
    expect(host.querySelector("img")!.hasAttribute("data-theme-icon")).toBe(true);
    expect(onDesktop("linux:field-notes")).toEqual([["svg", "20"]]);
    act(() => root.unmount());
  });

  it("put the icon choice back to our own when its theme was removed", async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve({
        data: url === "/linux-apps/icon-themes" ? [{ id: "WhiteSur-light" }, { id: "WhiteSur-dark" }] : [],
      }),
    );
    useAppearanceStore.setState({ icons: "fluent", mode: "light" });
    await reloadLinuxLaunchers();
    expect(useAppearanceStore.getState().icons).toBe("imbatranimos");
    expect(get).toHaveBeenLastCalledWith("/linux-apps/launchers", {
      params: { languages: navigator.languages.join(",") },
    });
  });

  it("keep the icon choice while its theme is installed, and while the list of themes can't be read", async () => {
    get.mockImplementation((url: string) =>
      Promise.resolve({
        data: url === "/linux-apps/icon-themes" ? [{ id: "WhiteSur-light" }, { id: "WhiteSur-dark" }] : [],
      }),
    );
    useAppearanceStore.setState({ icons: "whitesur", mode: "light" });
    await reloadLinuxLaunchers();
    expect(useAppearanceStore.getState().icons).toBe("whitesur");

    get.mockImplementation((url: string) =>
      url === "/linux-apps/icon-themes" ? Promise.reject(new Error("offline")) : Promise.resolve({ data: [] }),
    );
    await reloadLinuxLaunchers();
    expect(useAppearanceStore.getState().icons).toBe("whitesur");
  });

  it("keep their desktop actions, and start one the way the entry starts", async () => {
    syncLinuxLaunchers([
      {
        id: "firefox",
        name: "Firefox",
        comment: "",
        hasIcon: false,
        actions: [{ id: "new-window", name: "Fereastră nouă" }],
      },
      { id: "gimp", name: "GIMP", comment: "", hasIcon: false },
    ]);
    expect(linuxLauncherActions("linux:firefox")).toEqual([{ id: "new-window", name: "Fereastră nouă" }]);
    expect(linuxLauncherActions("linux:gimp")).toEqual([]);
    expect(linuxLauncherActions("notepad")).toEqual([]);
    await launchLinuxApp("linux:firefox", "new-window");
    expect(post).toHaveBeenCalledWith(
      "/linux-apps/launchers/firefox/actions/new-window/launch",
      expect.objectContaining({ session: expect.any(String) }),
    );
  });

  it("hand an opened file to the program, and keep Start with no file", async () => {
    syncLinuxLaunchers([{ id: "writer", name: "Writer", comment: "", hasIcon: false, opens: ["ODT", "rtf"] }]);
    expect(openApp("linux:writer", { openPath: "docs/a.odt", root: "home" })).toBe("");
    expect(post).toHaveBeenCalledWith("/linux-apps/launchers/writer/launch", {
      session: expect.any(String),
      launch: LAUNCH_ID,
      path: "docs/a.odt",
      root: "home",
    });
    post.mockClear();
    expect(openApp("linux:writer")).toBe("");
    expect(post).toHaveBeenCalledWith("/linux-apps/launchers/writer/launch", {
      session: expect.any(String),
      launch: LAUNCH_ID,
    });
  });

  it("leave no launch behind when the program did not start", async () => {
    post.mockRejectedValueOnce(new Error("no"));
    await launchLinuxApp("linux:gone");
    expect(launchOf({ launch: "", appId: "gone", pid: 0 })).toBe(null);
    await launchLinuxApp("linux:gone");
    expect(launchOf({ launch: "", appId: "gone", pid: 0 })?.appId).toBe("linux:gone");
  });

  it("say which types they open, lowercase, and only those that open some", () => {
    syncLinuxLaunchers([
      { id: "writer", name: "Writer", comment: "", hasIcon: false, opens: ["ODT", "rtf"] },
      { id: "gimp", name: "GIMP", comment: "", hasIcon: false },
    ]);
    expect(linuxAppsOpening(["odt", "a.odt"])).toEqual(["linux:writer"]);
    expect(linuxAppsOpening([""])).toEqual([]);
    expect(linuxAppsOpening(null)).toEqual(["linux:writer"]);
    expect(linuxOpenedKeys().sort()).toEqual(["odt", "rtf"]);
  });
});
