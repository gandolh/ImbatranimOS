// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SystemProvider, useUnsavedGuard } from "@imbatranim/ui";

const { localSignOut } = vi.hoisted(() => ({ localSignOut: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../modules/auth/api/authApi", () => ({ localSignOut }));

import { createSystemHandle } from "../../../system/createSystemHandle";
import { topVisibleWindowId, useWindowStore, type WorkspaceId } from "../../store/windowStore";
import { logOff } from "./sessionActions";

const SIZE = { width: 640, height: 480 };
const MIN = { width: 200, height: 120 };

type Save = "works" | "fails";

/** An editor as the add-ons write theirs: the kit's guard over a dirty flag, through the window's own handle. */
function Editor({ name, save }: { name: string; save: Save }) {
  const [dirty, setDirty] = useState(true);
  const dialog = useUnsavedGuard(dirty, name, () => {
    if (save === "fails") return Promise.reject(new Error("disk full"));
    setDirty(false);
    return Promise.resolve();
  });
  return (
    <>
      <textarea aria-label={name} />
      {dialog}
    </>
  );
}

let container: HTMLDivElement;
let root: Root;
const reload = vi.fn();
const store = () => useWindowStore.getState();

function open(name: string, workspace: WorkspaceId, appId = "notepad"): string {
  store().setActiveWorkspace(workspace);
  return store().openWindow(appId, name, SIZE, MIN);
}

function mount(editors: { id: string; name: string; save?: Save }[]) {
  act(() =>
    root.render(
      <>
        {editors.map(({ id, name, save = "works" }) => (
          <div key={id} data-window-id={id}>
            <div data-window-content="">
              <SystemProvider system={createSystemHandle("notepad", id)}>
                <Editor name={name} save={save} />
              </SystemProvider>
            </div>
          </div>
        ))}
      </>,
    ),
  );
}

/** React renders what an `act` queued when it ends, so an answer's save, its render and the next question take a round each. */
const settle = async () => {
  for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
};
const dialogs = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')];
/** The document the one open question names, or null; two questions at once is a failure of its own. */
const question = () => {
  expect(dialogs().length).toBeLessThanOrEqual(1);
  return dialogs()[0]?.querySelector("p .font-semibold")?.textContent ?? null;
};
const answer = async (label: string) => {
  const button = [...dialogs()[0].querySelectorAll("button")].find((b) => b.textContent === label);
  act(() => button!.click());
  await settle();
};
const pressLogOff = async () => {
  act(() => logOff());
  await settle();
};
const loggedOff = () => reload.mock.calls.length;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });
  useWindowStore.setState({ windows: [], activeWorkspace: 1, closeGuards: {}, pendingCloses: new Set() });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("Log off with unsaved text", () => {
  it("asks one window after another in the list's order, each in front on its own workspace, then logs off", async () => {
    const a = open("a.txt", 2);
    const b = open("b.txt", 1);
    const c = open("c.txt", 2);
    store().hideWindow(b);
    store().setActiveWorkspace(1);
    mount([
      { id: c, name: "c.txt" },
      { id: a, name: "a.txt" },
      { id: b, name: "b.txt" },
    ]);

    await pressLogOff();
    expect([question(), store().activeWorkspace, topVisibleWindowId()]).toEqual(["a.txt", 2, a]);
    await answer("Don't Save");
    expect([question(), store().activeWorkspace, topVisibleWindowId()]).toEqual(["b.txt", 1, b]);
    await answer("Save");
    expect([question(), store().activeWorkspace, topVisibleWindowId()]).toEqual(["c.txt", 2, c]);
    expect(store().windows.map((w) => w.id)).toEqual([a, b, c]);
    expect(loggedOff()).toBe(0);

    await answer("Don't Save");
    expect(store().windows).toEqual([]);
    expect(localSignOut).toHaveBeenCalledTimes(1);
    expect(loggedOff()).toBe(1);
  });

  it("Cancel at the second keeps every window as it was and logs nobody off; the next press asks again", async () => {
    const a = open("a.txt", 1);
    const b = open("b.txt", 2);
    const c = open("c.txt", 1);
    store().hideWindow(a);
    mount([
      { id: a, name: "a.txt" },
      { id: b, name: "b.txt" },
      { id: c, name: "c.txt" },
    ]);
    const before = store().windows;

    await pressLogOff();
    await answer("Don't Save");
    expect(question()).toBe("b.txt");
    await answer("Cancel");

    expect(question()).toBeNull();
    expect(store().windows).toEqual(before);
    expect(store().activeWorkspace).toBe(1);
    expect(topVisibleWindowId()).toBe(c);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("c.txt");
    expect(localSignOut).not.toHaveBeenCalled();
    expect(loggedOff()).toBe(0);

    await pressLogOff();
    expect(question()).toBe("a.txt");
    await answer("Cancel");
  });

  it("a save that fails stops it, with the text still there", async () => {
    const a = open("a.txt", 1);
    const b = open("b.txt", 1);
    mount([
      { id: a, name: "a.txt", save: "fails" },
      { id: b, name: "b.txt" },
    ]);

    await pressLogOff();
    await answer("Save");
    expect(question()).toBeNull();
    expect(store().windows.map((w) => [w.id, w.unsaved])).toEqual([
      [a, true],
      [b, true],
    ]);
    expect(localSignOut).not.toHaveBeenCalled();
  });

  it("a second press while a question is open does nothing", async () => {
    const a = open("a.txt", 1);
    const b = open("b.txt", 1);
    mount([
      { id: a, name: "a.txt" },
      { id: b, name: "b.txt" },
    ]);

    await pressLogOff();
    await pressLogOff();
    expect(question()).toBe("a.txt");
    expect(loggedOff()).toBe(0);
    await answer("Don't Save");
    expect(question()).toBe("b.txt");
    await pressLogOff();
    expect(question()).toBe("b.txt");
    await answer("Don't Save");
    expect(localSignOut).toHaveBeenCalledTimes(1);
    expect(loggedOff()).toBe(1);
  });

  it("with nothing unsaved the windows go in the same tick, and the Terminal's guard is not run", async () => {
    const terminal = open("Terminal", 1, "repl-interpreter");
    const endShell = vi.fn(() => Promise.resolve(false));
    createSystemHandle("repl-interpreter", terminal).window.onCloseRequest(endShell);

    act(() => logOff());
    expect(store().windows).toEqual([]);
    expect(localSignOut).toHaveBeenCalledTimes(1);
    await settle();
    expect(loggedOff()).toBe(1);
    expect(endShell).not.toHaveBeenCalled();
  });
});
