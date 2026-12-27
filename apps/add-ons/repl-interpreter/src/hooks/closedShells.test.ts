// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closedShells, forgetClosedShell, noteClosedShell } from "./closedShells";

const A = { desktop: "desktop-of-one-tab", token: "token-a" };
const B = { desktop: "desktop-of-one-tab", token: "token-b" };

/** What the server answers for each token, and what it was asked, in order. A token without an answer has no network. */
let answers: Record<string, number>;
let asked: string[];
let endClosedShells: () => void;

beforeEach(async () => {
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.resetModules();
  ({ endClosedShells } = await import("./endClosedShells"));
  answers = {};
  asked = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const token = url.slice(url.lastIndexOf("/") + 1);
      asked.push(token);
      const status = answers[token];
      if (status === undefined) return Promise.reject(new TypeError("Failed to fetch"));
      return Promise.resolve(new Response(null, { status }));
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const settle = () => vi.advanceTimersByTimeAsync(0);

describe("the shells whose windows were closed without a connection", () => {
  it("are kept with the tab, each once, until one is forgotten", () => {
    noteClosedShell(A);
    noteClosedShell(A);
    noteClosedShell(B);
    expect(closedShells()).toEqual([A, B]);
    forgetClosedShell(A);
    expect(closedShells()).toEqual([B]);
    forgetClosedShell(B);
    expect(sessionStorage).toHaveLength(0);
  });

  it("are none when what the tab keeps can't be read", () => {
    noteClosedShell(A);
    const key = sessionStorage.key(0) ?? "";
    for (const damaged of ["{", "null", '{"desktop":"d"}', '[1,{"desktop":2,"token":"t"}]']) {
      sessionStorage.setItem(key, damaged);
      expect(closedShells()).toEqual([]);
    }
  });

  it("leave the list when the server has answered, and only then", async () => {
    noteClosedShell(A);
    noteClosedShell(B);
    answers = { [A.token]: 204, [B.token]: 401 };
    endClosedShells();
    await settle();
    expect(asked).toEqual([A.token, B.token]);
    expect(closedShells()).toEqual([B]);
  });

  it("are asked for again after 1, 2, 4, 8 and 8 seconds, and then no more", async () => {
    noteClosedShell(A);
    endClosedShells();
    await settle();
    const tries: number[] = [];
    for (let second = 1; second <= 60; second++) {
      const before = asked.length;
      await vi.advanceTimersByTimeAsync(1000);
      if (asked.length > before) tries.push(second);
    }
    expect(tries).toEqual([1, 3, 7, 15, 23]);
    expect(closedShells()).toEqual([A]);
  });

  it("are asked for at once when the connection is back, with the tries counted anew", async () => {
    noteClosedShell(A);
    endClosedShells();
    await settle();
    await vi.advanceTimersByTimeAsync(7_500);
    expect(asked).toHaveLength(4);
    answers = { [A.token]: 204 };
    endClosedShells();
    await settle();
    expect(asked).toHaveLength(5);
    expect(closedShells()).toEqual([]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toHaveLength(5);
  });
});

describe("the Terminal on the first screen", () => {
  it("asks when the page loads and when the browser is online again, and for an empty list never", async () => {
    await import("../index");
    await vi.dynamicImportSettled();
    window.dispatchEvent(new Event("online"));
    await vi.dynamicImportSettled();
    expect(asked).toEqual([]);

    noteClosedShell(A);
    window.dispatchEvent(new Event("online"));
    await vi.dynamicImportSettled();
    await settle();
    expect(asked).toEqual([A.token]);

    answers = { [A.token]: 204 };
    vi.resetModules();
    await import("../index");
    await vi.dynamicImportSettled();
    await settle();
    expect(asked).toEqual([A.token, A.token]);
    expect(closedShells()).toEqual([]);
  });
});
