// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const entry = (path: string) => ({ name: path, path, type: "file", size: 1, modifiedAt: "2026-12-01T10:00:00Z" });
vi.mock("../../lib/axios", () => ({
  api: { get: async () => ({ data: [entry("lake.jpg"), entry("mill.jpg"), entry("notes.txt")] }) },
}));
vi.mock("../../lib/recentFiles", () => ({ useRecentFilesQuery: () => ({ data: [] }) }));

import { FilePortalHost } from "../../system/filePortal";
import { LinuxWindowsConnection } from "./connection";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.getAnimations ??= () => [];

/** The session's socket: what the tab sent on it, and a way to say something from the other end. */
class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 1;
  sent: { type: string }[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  constructor() {
    FakeSocket.last = this;
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as { type: string });
  }
  close() {}
}

let container: HTMLDivElement;
let root: Root;
let connection: LinuxWindowsConnection;

beforeAll(async () => {
  await import("../../shared/components/files/FilePicker");
});
beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeSocket);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<FilePortalHost />));
  connection = new LinuxWindowsConnection();
  connection.start();
  FakeSocket.last.onopen?.();
});
afterEach(async () => {
  act(() => connection.stop());
  await settle();
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  });
const say = async (message: object) => {
  act(() => FakeSocket.last.onmessage?.({ data: JSON.stringify(message) }));
  await settle();
};
const ask = (id: number, title: string, more: object = {}) =>
  say({ type: "file_dialog", id, ask: { mode: "open", title, multiple: true, ...more } });
const title = () => document.querySelector('[role="dialog"] h2')?.textContent ?? null;
const button = (words: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(words))!;
const answers = () => FakeSocket.last.sent.filter((m) => m.type === "file_dialog_answer");

describe("the files a Linux app asks for", () => {
  it("are chosen in the desktop's dialog, titled and filtered as the app asks, and sent back once", async () => {
    await ask(7, "File Upload", { extensions: ["jpg"] });
    expect(title()).toBe("File Upload");
    expect(button("notes.txt")).toBeUndefined();
    act(() => button("lake.jpg").click());
    act(() => {
      button("mill.jpg").dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    });
    act(() => button("Open 2 files").click());
    await settle();
    expect(title()).toBeNull();
    expect(answers()).toEqual([
      {
        type: "file_dialog_answer",
        id: 7,
        choices: [
          { root: "home", path: "lake.jpg" },
          { root: "home", path: "mill.jpg" },
        ],
      },
    ]);
  });

  it("are none when the dialog is closed, and the next app's dialog follows", async () => {
    await ask(1, "First");
    await ask(2, "Second");
    expect(title()).toBe("First");
    act(() => button("×").click());
    await settle();
    expect(answers()).toEqual([{ type: "file_dialog_answer", id: 1, choices: [] }]);
    expect(title()).toBe("Second");
  });

  it("aren't asked for any more when the backend takes the dialog away, in front or waiting, and nothing is said", async () => {
    await ask(1, "First");
    await ask(2, "Second");
    await ask(3, "Third");
    await say({ type: "file_dialog", id: 2, ask: null });
    await say({ type: "file_dialog", id: 1, ask: null });
    expect(title()).toBe("Third");
    expect(answers()).toEqual([]);
  });

  it("aren't asked for any more when the socket is gone", async () => {
    await ask(1, "First");
    const socket = FakeSocket.last;
    act(() => socket.onclose?.({ code: 1006 }));
    await settle();
    expect(title()).toBeNull();
    expect(answers()).toEqual([]);
  });
});
