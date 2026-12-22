// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../../lib/axios", () => ({ api: { get, post } }));

import { useNotificationStore } from "../../shared/store/notificationStore";
import { BackupSettings } from "./BackupSettings";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const preview = {
  id: "upload-1",
  manifest: { createdAt: "2026-12-20T10:00:00.000Z", imageVersion: "1.0.0", excluded: [] },
  entries: [{ name: "Documents", directory: true, replacesExisting: true }],
  fileCount: 1,
  totalBytes: 10,
  neededBytes: 8202,
  freeBytes: 1000,
  fits: true,
};

let container: HTMLDivElement;
let root: Root;
let answer: { restored: string[]; keptIn?: string };

beforeEach(async () => {
  vi.useFakeTimers();
  useNotificationStore.getState().clearAll();
  get.mockResolvedValue({ data: null });
  post.mockImplementation((path: string) =>
    Promise.resolve({ data: path === "/backup/restore/inspect" ? preview : answer }),
  );
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root.render(<BackupSettings />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const choose = async () => {
  const file = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(file, "files", { value: [new File(["x"], "backup.tar.gz")] });
  await act(async () => file.dispatchEvent(new Event("change", { bubbles: true })));
};

const restore = async () => {
  await choose();
  const word = container.querySelector<HTMLInputElement>("#restore-confirm")!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(word, "RESTORE");
    word.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const button = [...container.querySelectorAll("button")].find((b) => b.textContent === "Restore and reload")!;
  await act(async () => button.click());
  return useNotificationStore.getState().notifications[0];
};

it("names the folder that still holds newer files after a restore", async () => {
  answer = { restored: ["Documents"], keptIn: ".imbatranim-rollback-1" };
  const said = await restore();
  expect(said.level).toBe("warning");
  expect(said.body).toContain("They are in .imbatranim-rollback-1, in your home folder.");
});

it("says only that the restore is complete when every file went back", async () => {
  answer = { restored: ["Documents"] };
  const said = await restore();
  expect(said.level).toBe("success");
  expect(said.body).toMatch(/taken with\.$/);
});

it("says what a backup brings with it before RESTORE is typed", async () => {
  await choose();
  const text = container.textContent ?? "";
  expect(text).toContain("Restore only one you made yourself, or one from somebody you trust.");
  expect(text.indexOf("Restore only one")).toBeLessThan(text.indexOf("Type RESTORE"));
});
