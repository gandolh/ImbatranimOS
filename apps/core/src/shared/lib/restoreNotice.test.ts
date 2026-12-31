// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("../../lib/axios", () => ({ api: { post } }));

import { useNotificationStore } from "../store/notificationStore";
import { tellAboutRestore } from "./restoreNotice";

const NOTICE = { title: "A restore was interrupted", body: "Your files are as they were before it." };
const shown = () =>
  useNotificationStore.getState().notifications.map(({ title, body, level }) => ({ title, body, level }));

beforeEach(() => {
  useNotificationStore.getState().clearAll();
  post.mockReset();
});

it("shows what the server has to tell about a restore", async () => {
  post.mockImplementation((url: string) =>
    Promise.resolve({ data: { notice: url === "/backup/notice/claim" ? NOTICE : { title: "another route" } } }),
  );

  await tellAboutRestore();

  expect(shown()).toEqual([{ ...NOTICE, level: "warning" }]);
  expect(useNotificationStore.getState().toasts).toHaveLength(1);
});

it("asks again as long as the server has more, and shows each by itself", async () => {
  const kept = (folder: string) => ({ title: "Restore complete", body: `They are in ${folder}, in your home folder.` });
  post.mockResolvedValueOnce({ data: { notice: kept("one"), more: true } });
  post.mockResolvedValueOnce({ data: { notice: kept("two"), more: true } });
  post.mockResolvedValueOnce({ data: { notice: NOTICE } });

  await tellAboutRestore();

  const newestFirst = [NOTICE, kept("two"), kept("one")];
  expect(shown()).toEqual(newestFirst.map((notice) => ({ ...notice, level: "warning" })));
  expect(post).toHaveBeenCalledTimes(3);
});

it("shows nothing when there is nothing to tell, or no answer", async () => {
  post.mockResolvedValueOnce({ data: { notice: null } });
  await tellAboutRestore();
  post.mockRejectedValueOnce(new Error("offline"));
  await tellAboutRestore();

  expect(shown()).toEqual([]);
});
