import { beforeEach, describe, expect, it, vi } from "vitest";
import { desktopSessionId } from "@imbatranim/ui";

const { get, del, post } = vi.hoisted(() => ({ get: vi.fn(), del: vi.fn(), post: vi.fn() }));
vi.mock("../../../lib/axios", () => ({ api: { get, delete: del, post } }));

import { getStatus, localSignOut } from "./authApi";

describe("getStatus", () => {
  beforeEach(() => get.mockReset());

  it("probes /me", async () => {
    get.mockResolvedValueOnce({ data: { user: { subject: "local-owner", username: "gandolh" } } });
    await getStatus();
    expect(get).toHaveBeenCalledWith("/me");
  });

  it("200 is signed in, with the session", async () => {
    get.mockResolvedValueOnce({ data: { user: { subject: "local-owner", username: "gandolh" } } });
    expect(await getStatus()).toEqual({
      authenticated: true,
      session: { subject: "local-owner", username: "gandolh" },
    });
  });

  it("401 is signed out", async () => {
    get.mockRejectedValueOnce({ response: { status: 401 } });
    expect(await getStatus()).toEqual({ authenticated: false, session: null });
  });

  it("a network failure is signed out too", async () => {
    get.mockRejectedValueOnce(new Error("Network Error"));
    expect(await getStatus()).toEqual({ authenticated: false, session: null });
  });
});

describe("signing out", () => {
  let sent: string[];
  let answerEnd: { ok: () => void; fail: () => void };

  beforeEach(() => {
    sent = [];
    del.mockImplementation((path: string) => {
      sent.push(`DELETE ${path}`);
      return new Promise<void>((ok, fail) => {
        answerEnd = { ok, fail: () => fail(new Error("no answer")) };
      });
    });
    post.mockImplementation((path: string) => {
      sent.push(`POST ${path}`);
      return Promise.resolve();
    });
  });

  it("ends this tab's desktop first, while the sign-in still counts", async () => {
    const out = localSignOut();
    expect(sent).toEqual([`DELETE /desktop-sessions/${desktopSessionId()}`]);
    await Promise.resolve();
    expect(sent).toHaveLength(1);
    answerEnd.ok();
    await out;
    expect(sent.slice(1)).toEqual(["POST /identity/local/sign-out"]);
  });

  it("signs out all the same when the desktop can't be ended", async () => {
    const out = localSignOut();
    answerEnd.fail();
    await out;
    expect(sent.slice(1)).toEqual(["POST /identity/local/sign-out"]);
  });
});
