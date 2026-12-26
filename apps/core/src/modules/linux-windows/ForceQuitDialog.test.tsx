// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { post } = vi.hoisted(() => ({ post: vi.fn<(path: string, body: object) => Promise<unknown>>() }));
vi.mock("../../lib/axios", () => ({ api: { post } }));
vi.mock("../../manifest", () => ({ APP_REGISTRY: [{ id: "linux:gimp", name: "GIMP" }] }));

import { useNotificationStore } from "../../shared/store/notificationStore";
import { ForceQuitDialog } from "./ForceQuitDialog";
import { useLinuxWindowsStore, type LinuxToplevel } from "./linuxWindowsStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

const linuxWindow = (windowId: string, appId: string, pid: number): LinuxToplevel => ({
  toplevel: pid,
  windowId,
  pid,
  parent: null,
  modal: false,
  title: windowId,
  appId,
  width: 400,
  height: 300,
  scale: 1,
  geometry: { x: 0, y: 0, width: 400, height: 300 },
  decorations: "server",
  min: { width: 0, height: 0 },
  max: { width: 0, height: 0 },
});

let container: HTMLDivElement;
let root: Root;
const store = () => useLinuxWindowsStore.getState();

beforeEach(() => {
  post.mockReset().mockResolvedValue({ data: {} });
  store().clear();
  useNotificationStore.setState({ notifications: [] });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<ForceQuitDialog />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const dialog = () => document.querySelector('[role="alertdialog"][data-open]');
const button = (words: string) =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find((b) => b.textContent === words);
const press = async (words: string) => {
  await act(async () => button(words)!.click());
};
const open = (windows: LinuxToplevel[], windowId: string, why: "hangs" | "asked") =>
  act(() => {
    for (const w of windows) store().add(w);
    store().askForceQuit(windowId, why);
  });

describe("the force quit question", () => {
  it("names the app that hangs and says what is lost; Wait ends nothing", async () => {
    expect(dialog()).toBeNull();
    open([linuxWindow("w1", "gimp", 41)], "w1", "hangs");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("GIMP isn't responding");
    expect(dialog()?.textContent).toContain("You can wait, or force it to quit. Unsaved work in it is lost.");
    expect(dialog()?.textContent).not.toContain("windows");
    await press("Wait");
    expect(dialog()).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it("ends the window's one process with SIGKILL", async () => {
    open([linuxWindow("w1", "gimp", 41), linuxWindow("w2", "foot", 42)], "w2", "hangs");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("foot isn't responding");
    await press("Force quit");
    expect(post.mock.calls).toEqual([["/system/processes/42/kill", { signal: "SIGKILL" }]]);
    expect(dialog()).toBeNull();
  });

  it("asks first when it comes from the taskbar menu, and counts the windows that close with it", async () => {
    open(
      [
        linuxWindow("w1", "gimp", 41),
        linuxWindow("w2", "gimp", 41),
        linuxWindow("w3", "gimp", 41),
        { ...linuxWindow("w4", "gimp", 41), parent: 41 },
      ],
      "w1",
      "asked",
    );
    expect(dialog()?.querySelector("h2")?.textContent).toBe("Force quit GIMP?");
    expect(dialog()?.textContent).toContain("Unsaved work in it is lost. This closes its 3 windows.");
    expect(dialog()?.textContent).not.toContain("You can wait");
    await press("Cancel");
    expect(post).not.toHaveBeenCalled();
  });

  it("shows two apps' questions one after the other", async () => {
    open([linuxWindow("w1", "gimp", 41), linuxWindow("w2", "foot", 42)], "w1", "hangs");
    act(() => store().askForceQuit("w2", "hangs"));
    await press("Wait");
    expect(dialog()?.querySelector("h2")?.textContent).toBe("foot isn't responding");
  });

  it("says so when the app could not be ended, and says nothing when it was gone already", async () => {
    post.mockRejectedValueOnce({ response: { status: 403, data: { message: "owned by a different user" } } });
    open([linuxWindow("w1", "gimp", 41)], "w1", "asked");
    await press("Force quit");
    expect(useNotificationStore.getState().notifications.map((n) => [n.title, n.body, n.level])).toEqual([
      ["GIMP did not quit", "owned by a different user", "error"],
    ]);
    useNotificationStore.setState({ notifications: [] });
    post.mockRejectedValueOnce({ response: { status: 404, data: { message: "No such process: 41" } } });
    act(() => store().askForceQuit("w1", "asked"));
    await press("Force quit");
    expect(useNotificationStore.getState().notifications).toEqual([]);
  });
});
