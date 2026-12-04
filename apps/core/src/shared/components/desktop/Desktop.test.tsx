// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { AppConfig } from "../../../contract";
import { useNotificationStore } from "../../store/notificationStore";

const ctl = vi.hoisted(() => ({
  apps: [] as AppConfig[],
  files: {} as Record<string, string | null>,
  opened: [] as unknown[][],
}));

vi.mock("../../registry/enabledApps", () => ({
  useEnabledApps: () => ctl.apps,
  getEnabledApps: () => ctl.apps,
  NON_DISABLEABLE: new Set<string>(),
}));

vi.mock("../../../lib/axios", () => ({
  api: {
    post: vi.fn(() => Promise.resolve({ data: {} })),
    put: vi.fn(() => Promise.resolve({ data: {} })),
    get: vi.fn((url: string, opts?: { params?: { path?: string } }) => {
      if (url === "/files") {
        return Promise.resolve({
          data: Object.entries(ctl.files).map(([name, content]) => ({
            name,
            path: `Desktop/${name}`,
            type: content === null ? "directory" : "file",
            size: content?.length ?? 0,
            modifiedAt: "2026-12-04T10:00:00Z",
          })),
        });
      }
      if (url === "/files/content") {
        const name = opts?.params?.path?.slice("Desktop/".length) ?? "";
        return Promise.resolve({ data: { content: ctl.files[name] ?? "" } });
      }
      return Promise.reject(new Error("offline"));
    }),
  },
}));

vi.mock("../../intents/openApp", () => ({
  openApp: (...args: unknown[]) => {
    ctl.opened.push(args);
    return "";
  },
}));

vi.mock("../../registry/associations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../registry/associations")>()),
  resolveOpener: (name: string) =>
    name.endsWith(".txt") ? { appId: "notepad", reason: "declared" } : { appId: "", reason: "none" },
}));

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const { Desktop } = await import("./Desktop");
const { launcherText, useDesktopFolderStore } = await import("./desktopFolder");

const Icon = () => null;

function app(id: string, name: string, desktopLayer?: AppConfig["desktopLayer"]): AppConfig {
  return {
    id,
    name,
    description: "",
    meta: [],
    icon: Icon,
    component: () => null,
    multiInstance: false,
    defaultSize: { width: 400, height: 300 },
    minSize: { width: 200, height: 150 },
    desktopLayer,
  };
}

function BrokenLayer(): never {
  throw new Error("notes store unreadable");
}

const NotesLayer = () => <div data-testid="notes-layer">a note</div>;

let container: HTMLDivElement;
let root: Root;
let consoleError: MockInstance<typeof console.error>;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container, { onCaughtError: () => {} });
  useNotificationStore.setState({ notifications: [], toasts: [] });
  useDesktopFolderStore.setState({ entries: null, launchers: {} });
  ctl.files = {};
  ctl.opened = [];
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  consoleError.mockRestore();
});

const mount = async (): Promise<void> => {
  await act(async () => {
    root.render(<Desktop wallpaper="plain" />);
    await new Promise((r) => setTimeout(r, 0));
  });
};

const icon = (label: string) => container.querySelector<HTMLElement>(`[role=button][aria-label="${label}"]`);

describe("desktop layers", () => {
  it("draws a layer that renders", async () => {
    ctl.apps = [app("sticky-notes", "Sticky Notes", NotesLayer)];
    await mount();
    expect(container.querySelector('[data-testid="notes-layer"]')?.textContent).toBe("a note");
    expect(useNotificationStore.getState().notifications).toHaveLength(0);
  });

  it("hides a layer that throws, keeps the desktop and the other layers, and says so once", async () => {
    ctl.apps = [app("broken-notes", "Broken Notes", BrokenLayer), app("sticky-notes", "Sticky Notes", NotesLayer)];
    ctl.files = { "broken-notes.desktop": launcherText(ctl.apps[0]) };
    await mount();
    expect(container.querySelectorAll('[data-testid="notes-layer"]')).toHaveLength(1);
    expect(icon("Broken Notes")).not.toBeNull();

    const notices = useNotificationStore.getState().notifications;
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      title: "Broken Notes stopped working on the desktop.",
      appId: "broken-notes",
      level: "error",
    });

    await mount();
    expect(useNotificationStore.getState().notifications).toHaveLength(1);
  });
});

describe("the Desktop folder on the desktop", () => {
  const dblclick = (el: HTMLElement | null) =>
    act(() => void el?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })));

  it("draws launchers, folders and files, and opens each the way it decided", async () => {
    ctl.apps = [app("notepad", "Notepad"), app("terminal", "Terminal")];
    ctl.files = {
      "notepad.desktop": launcherText(ctl.apps[0]),
      Games: null,
      "notes.txt": "hi",
      "blob.bin": "?",
      "stray.desktop": "[Desktop Entry]\nName=Stray\nExec=rm -rf ~\n",
    };
    await mount();

    expect(
      [...container.querySelectorAll("[role=button][aria-label]")].map((e) => e.getAttribute("aria-label")),
    ).toEqual(["Notepad", "Games", "blob.bin", "notes.txt"]);

    dblclick(icon("Notepad"));
    dblclick(icon("Games"));
    dblclick(icon("notes.txt"));
    dblclick(icon("blob.bin"));
    expect(ctl.opened).toEqual([
      ["notepad"],
      ["file-manager", { navigatePath: "Desktop/Games", root: "home" }],
      ["notepad", { openPath: "Desktop/notes.txt", root: "home" }],
      ["file-manager", { navigatePath: "Desktop", root: "home" }],
    ]);
  });

  it("hides a launcher whose app is turned off", async () => {
    ctl.apps = [app("notepad", "Notepad")];
    ctl.files = { "terminal.desktop": launcherText(app("terminal", "Terminal")) };
    await mount();
    expect(icon("Terminal")).toBeNull();
  });
});
