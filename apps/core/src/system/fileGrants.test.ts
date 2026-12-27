// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SystemHttp } from "@imbatranim/ui";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("../lib/axios", () => ({ api: { post, get: vi.fn(async () => ({ data: [] })) } }));

import { grantFile, grantFolderAgain, grantsSettled } from "./fileGrants";
import { openApp } from "../shared/intents/openApp";
import { useWindowStore } from "../shared/store/windowStore";
import { useIntentStore } from "../shared/store/intentStore";
import { useAddonStore } from "../shared/store/addonStore";

function deferred() {
  let resolve!: () => void;
  let reject!: (err: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  post.mockReset();
  post.mockResolvedValue({ data: undefined });
  useWindowStore.setState({ windows: [], nextZIndex: 1, closeGuards: {}, activeWorkspace: 1 });
  useIntentStore.setState({ intents: new Map() });
  useAddonStore.setState({ disabled: [] });
});

describe("grantFile", () => {
  it("gives the copy the path as the user, saying what the dialog gave", async () => {
    await grantFile({ appId: "hollow", instanceId: "w1" }, { root: "home", path: "Documents" }, { expect: "folder" });
    expect(post).toHaveBeenCalledWith("/files/grants", {
      instanceId: "w1",
      appId: "hollow",
      root: "home",
      path: "Documents",
      expect: "folder",
    });
  });

  it("holds the copy’s calls until its grants settle, and no other copy’s", async () => {
    const held = deferred();
    post.mockReturnValueOnce(held.promise);
    void grantFile({ appId: "hollow", instanceId: "w2" }, { root: "home", path: "a.txt" });

    let settled = false;
    void grantsSettled("w2").then(() => {
      settled = true;
    });
    await expect(grantsSettled("other")).resolves.toBeUndefined();
    await Promise.resolve();
    expect(settled).toBe(false);

    held.resolve();
    await grantsSettled("w2");
    expect(settled).toBe(true);
  });

  it("a refused grant settles too: the app meets the 403 instead of waiting", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    post.mockRejectedValueOnce(new Error("Request failed with status code 403"));
    await expect(
      grantFile({ appId: "hollow", instanceId: "w3" }, { root: "home", path: "a.txt" }),
    ).resolves.toBeUndefined();
    await expect(grantsSettled("w3")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("grantFolderAgain", () => {
  it("names the window from before and no path, and the new window's calls wait for the answer", async () => {
    const held = deferred();
    post.mockReturnValueOnce(held.promise);
    grantFolderAgain({ appId: "image-viewer", instanceId: "new-1" }, "old-1");
    let settled = false;
    void grantsSettled("new-1").then(() => {
      settled = true;
    });
    await vi.waitFor(() =>
      expect(post.mock.calls).toEqual([
        ["/files/grants/again", { instanceId: "new-1", appId: "image-viewer", from: "old-1" }],
      ]),
    );
    expect(settled).toBe(false);
    held.resolve();
    await grantsSettled("new-1");
    expect(settled).toBe(true);
  });

  it("goes out after what the window from before is still being given", async () => {
    const held = deferred();
    post.mockReturnValueOnce(held.promise);
    grantFolderAgain({ appId: "image-viewer", instanceId: "new-2" }, "old-2");
    grantFolderAgain({ appId: "image-viewer", instanceId: "new-3" }, "new-2");
    await new Promise((r) => setTimeout(r));
    expect(post).toHaveBeenCalledTimes(1);
    held.resolve();
    await grantsSettled("new-3");
    expect(post.mock.calls.map(([, body]) => (body as { from: string }).from)).toEqual(["old-2", "new-2"]);
  });

  it("settles when it is refused", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    post.mockRejectedValueOnce(new Error("Request failed with status code 500"));
    grantFolderAgain({ appId: "image-viewer", instanceId: "new-4" }, "old-4");
    await expect(grantsSettled("new-4")).resolves.toBeUndefined();
    warn.mockRestore();
  });
});

describe("openApp gives the file it opens", () => {
  const grants = () => post.mock.calls.filter(([url]) => url === "/files/grants");

  it("to the new window, before the app can read it", async () => {
    const id = openApp("code-editor", { openPath: "Documents/a.txt", root: "home" });
    await grantsSettled(id);
    expect(grants()).toEqual([
      ["/files/grants", { instanceId: id, appId: "code-editor", root: "home", path: "Documents/a.txt" }],
    ]);
  });

  it("with its folder to read and its assets folder to add to, to an app that declares both", async () => {
    const id = openApp("notepad", { openPath: "Documents/a.txt", root: "home" });
    await grantsSettled(id);
    expect(grants()).toEqual([
      [
        "/files/grants",
        {
          instanceId: id,
          appId: "notepad",
          root: "home",
          path: "Documents/a.txt",
          withFolder: true,
          withAssets: true,
        },
      ],
    ]);
  });

  it("with its folder alone, to an app that reads the folder but attaches nothing", async () => {
    const id = openApp("image-viewer", { openPath: "Pictures/a.png", root: "home" });
    await grantsSettled(id);
    expect(grants()).toEqual([
      [
        "/files/grants",
        {
          instanceId: id,
          appId: "image-viewer",
          root: "home",
          path: "Pictures/a.png",
          withFolder: true,
        },
      ],
    ]);
  });

  it("to the open window of a single-instance app it re-delivers to", async () => {
    const id = openApp("clock");
    expect(openApp("clock", { openPath: "lists/today.json", root: "home" })).toBe(id);
    await grantsSettled(id);
    expect(grants()).toEqual([
      ["/files/grants", { instanceId: id, appId: "clock", root: "home", path: "lists/today.json" }],
    ]);
  });

  it("each side of a comparison, and no text side", async () => {
    const id = openApp("diff", {
      leftRoot: "home",
      leftPath: "a.txt",
      rightRoot: "notes",
      rightPath: "b.txt",
    });
    await grantsSettled(id);
    expect(grants().map(([, body]) => body)).toEqual([
      { instanceId: id, appId: "diff", root: "home", path: "a.txt" },
      { instanceId: id, appId: "diff", root: "notes", path: "b.txt" },
    ]);
    post.mockClear();
    const head = openApp("diff", { leftText: "old", rightRoot: "home", rightPath: "repo/c.ts" });
    await grantsSettled(head);
    expect(grants().map(([, body]) => body)).toEqual([
      { instanceId: head, appId: "diff", root: "home", path: "repo/c.ts" },
    ]);
  });

  it("nothing for an app’s notification action, which has no copy to hand on from", async () => {
    const file = { openPath: "Documents/secret.txt", root: "home" };
    const id = openApp("notepad", file, { appId: "notepad" });
    await grantsSettled(id);
    expect(post).not.toHaveBeenCalled();
    expect(useIntentStore.getState().consumeIntent(id)).toEqual(file);
  });

  it("not to Files, which acts as the user, nor without a file", async () => {
    const files = openApp("file-manager", { openPath: "Documents", root: "home" });
    const notepad = openApp("notepad");
    await Promise.all([grantsSettled(files), grantsSettled(notepad), Promise.resolve()]);
    expect(grants()).toEqual([]);
  });

  function appClient(instanceId: () => string) {
    const appPost = vi.fn(async (_url: string, _body?: unknown) => {
      await grantsSettled(instanceId());
      return { data: undefined, status: 204, headers: {} };
    });
    return { appPost, http: { post: appPost } as unknown as SystemHttp };
  }

  it("an app opening itself gives with its own token, and never waits on itself", async () => {
    const id = openApp("clock");
    const { appPost, http } = appClient(() => id);
    const file = { openPath: "lists/today.json", root: "home" };
    expect(openApp("clock", file, { appId: "clock", http })).toBe(id);
    await grantsSettled(id);
    expect(appPost).toHaveBeenCalledWith("/files/grants", {
      instanceId: id,
      appId: "clock",
      root: "home",
      path: "lists/today.json",
    });
    expect(appPost).toHaveBeenCalledWith("/files/recent", {
      root: "home",
      path: "lists/today.json",
      appId: "clock",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("an app opening another gives with its own token, never the folder or assets folder, and records no recent for it", async () => {
    const { appPost, http } = appClient(() => "hollow-window");
    const id = openApp("notepad", { openPath: "a.txt", root: "home" }, { appId: "hollow", http });
    await grantsSettled(id);
    expect(appPost.mock.calls).toEqual([
      ["/files/grants", { instanceId: id, appId: "notepad", root: "home", path: "a.txt" }],
    ]);
    expect(post).not.toHaveBeenCalled();
  });
});
