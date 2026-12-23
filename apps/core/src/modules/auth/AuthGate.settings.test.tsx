// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The settings and the stores are the real ones; only the requests are stood in for.
const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("../../lib/axios", () => ({ api: { get, put, delete: vi.fn() } }));
vi.mock("./api/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/authApi")>()),
  getStatus: async () => ({ authenticated: true, session: { subject: "local-owner", username: "Ana" } }),
  getIdentity: async () => ({ setUp: true, setupTokenRequired: false }),
}));
vi.mock("../../shared/store/oldDataStore", () => ({ checkOldDataAtSignIn: vi.fn() }));

import { AuthGate } from "./AuthGate";
import { useAuthStore } from "./store/authStore";
import { resetPrefsForTest } from "../../lib/prefs";
import { DEFAULT_START_PINS, useStartPinsStore } from "../../shared/store/startPinsStore";
import { useAddonStore } from "../../shared/store/addonStore";
import { useStartupStore } from "../../shared/store/startupStore";
import { useDesktopStore } from "../../shared/store/desktopStore";
import { useAssociationStore } from "../../shared/registry/associations";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SERVER = {
  data: { "imbatranimos:start-pins": '{"state":{"pins":["calendar","clock","paint"]},"version":1}' },
};
const away = () => Promise.reject(Object.assign(new Error("502"), { response: { status: 502 } }));
/** A request that is never answered: it fails only if it was given a time limit. */
const silent = (_url: string, config?: { timeout?: number }) =>
  new Promise((_resolve, reject) => {
    if (config?.timeout) setTimeout(() => reject(new Error("timeout")), config.timeout);
  });

let container: HTMLDivElement;
let root: Root;

function Desktop() {
  return <p>desktop: {useStartPinsStore((s) => s.pins).join(",")}</p>;
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const shown = () => container.textContent ?? "";
const tryNow = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Try now");
const press = () => act(async () => void tryNow()!.click());
const online = () => act(async () => void window.dispatchEvent(new Event("online")));
const FAILED = "Your settings didn't load. Trying again…";

async function open() {
  await act(async () => {
    root.render(
      <AuthGate>
        <Desktop />
      </AuthGate>,
    );
  });
  await pass(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  useStartPinsStore.setState({ pins: DEFAULT_START_PINS });
  // After the store: the reset drops the write that setting it has queued.
  resetPrefsForTest();
  localStorage.clear();
  useAuthStore.setState({ ready: false, authenticated: false, everAuthenticated: false, locked: false });
  get.mockReset();
  put.mockReset();
  put.mockResolvedValue({ data: {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("the wait for the settings", () => {
  it("opens the desktop with the server's settings after a failed read and a good one", async () => {
    localStorage.setItem("wallpaper-storage", '{"state":{},"version":1}');
    get.mockImplementationOnce(away).mockResolvedValue(SERVER);
    await open();
    expect(shown()).toContain("Reading your settings.");
    expect(shown()).not.toContain("desktop:");
    expect(shown()).not.toContain(FAILED);
    await pass(999);
    expect(get).toHaveBeenCalledTimes(1);
    await pass(1);
    expect(shown()).toContain("desktop: calendar,clock,paint");
  });

  it("tries after 1, 2, 4 and then every 8 seconds, and says so from the second failure", async () => {
    get.mockImplementation(away);
    await open();
    let tries = 1;
    for (const wait of [1000, 2000, 4000, 8000, 8000]) {
      await pass(wait - 1);
      expect(get).toHaveBeenCalledTimes(tries);
      await pass(1);
      expect(get).toHaveBeenCalledTimes(++tries);
      expect(shown()).toContain(FAILED);
    }
    expect(shown()).not.toContain("desktop:");
    expect(put).not.toHaveBeenCalled();
  });

  it("tries at once on Try now and when the browser is online again, with one timer after", async () => {
    get.mockImplementation(away);
    await open();
    await pass(1000);
    await press();
    expect(get).toHaveBeenCalledTimes(3);
    await online();
    expect(get).toHaveBeenCalledTimes(4);
    // The fourth failure waits 8 seconds, and nothing older is still ticking.
    await pass(7999);
    expect(get).toHaveBeenCalledTimes(4);
    await pass(1);
    expect(get).toHaveBeenCalledTimes(5);
  });

  it("does nothing on Try now while a read is under way", async () => {
    get.mockImplementationOnce(away).mockImplementationOnce(away).mockImplementation(silent);
    await open();
    await pass(1000 + 2000);
    expect(get).toHaveBeenCalledTimes(3);
    await press();
    await online();
    expect(get).toHaveBeenCalledTimes(3);
  });

  it("counts a read that is never answered as a failure", async () => {
    get.mockImplementationOnce(silent).mockResolvedValue(SERVER);
    await open();
    await pass(10_000 + 1000);
    expect(shown()).toContain("desktop: calendar,clock,paint");
  });

  it("stops trying once the desktop is there", async () => {
    get.mockImplementationOnce(away).mockResolvedValue(SERVER);
    await open();
    await pass(1000);
    await online();
    await pass(60_000);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("opens the desktop when a saved value is damaged, and leaves the server's copy alone", async () => {
    get.mockResolvedValue({
      data: {
        ...SERVER.data,
        "imbatranimos:addons": '{"state":{"disabled":null},"version":0}',
        "imbatranimos:startup": '{"state":{"apps":7},"version":0}',
        "imbatranimos:file-associations": '{"state":{"overrides":null},"version":0}',
        "desktop-storage": '{"state":{"iconPositions":null},"version":2}',
      },
    });
    await open();
    expect(shown()).toContain("desktop: calendar,clock,paint");
    expect(useAddonStore.getState().disabled).toEqual([]);
    expect(useStartupStore.getState().apps).toEqual([]);
    expect(useAssociationStore.getState().overrides).toEqual({});
    expect(useDesktopStore.getState().iconPositions).toEqual({});
    await pass(5000);
    const written = put.mock.calls.flatMap(([, body]) =>
      (body as { entries: { key: string }[] }).entries.map((e) => e.key),
    );
    for (const key of [
      "imbatranimos:addons",
      "imbatranimos:startup",
      "imbatranimos:file-associations",
      "desktop-storage",
    ])
      expect(written).not.toContain(key);
  });

  it("goes back to sign-in when the session is gone, and stops trying", async () => {
    get.mockImplementation(away);
    await open();
    await pass(1000);
    await act(async () => void window.dispatchEvent(new CustomEvent("auth:unauthorized")));
    expect(shown()).toContain("Enter this machine's password");
    await online();
    await pass(60_000);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
