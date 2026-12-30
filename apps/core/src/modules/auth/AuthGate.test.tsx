// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getStatus, getIdentity, localSignIn } = vi.hoisted(() => ({
  getStatus: vi.fn(),
  getIdentity: vi.fn(),
  localSignIn: vi.fn(),
}));
vi.mock("./api/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/authApi")>()),
  getStatus,
  getIdentity,
  localSignIn,
}));
vi.mock("../../lib/prefs", () => ({
  flushPrefs: vi.fn(),
  flushPrefsKeepalive: vi.fn(),
  hydratePrefs: vi.fn(() => Promise.resolve()),
}));
vi.mock("../../shared/store/dotfiles", () => ({
  rehydrateDotfileStores: vi.fn(() => Promise.resolve()),
}));

import { AuthGate } from "./AuthGate";
import { useAuthStore } from "./store/authStore";
import { rehydrateDotfileStores } from "../../shared/store/dotfiles";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { queryClient } from "../../lib/queryClient";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SIGNED_OUT = { authenticated: false, session: null };
const CLAIMED = { setUp: true, setupTokenRequired: false };

let container: HTMLDivElement;
let root: Root;

async function renderWith(
  status: typeof SIGNED_OUT | Record<string, unknown>,
  identity: Record<string, unknown> = CLAIMED,
): Promise<string> {
  getStatus.mockResolvedValue(status);
  getIdentity.mockResolvedValue(identity);
  await act(async () => {
    root.render(
      <AuthGate>
        <p>the desktop</p>
      </AuthGate>,
    );
  });
  return container.textContent ?? "";
}

beforeEach(() => {
  useAuthStore.setState({
    ready: false,
    authenticated: false,
    session: null,
    locked: false,
    everAuthenticated: false,
    identity: null,
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  getStatus.mockReset();
  getIdentity.mockReset();
});

describe("AuthGate", () => {
  it("shows the desktop for a live session", async () => {
    const text = await renderWith({
      ...SIGNED_OUT,
      authenticated: true,
      session: { subject: "local-owner", username: "gandolh" },
    });
    expect(text).toContain("the desktop");
  });

  it("shows the desktop when a store can't take the settings that were read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(rehydrateDotfileStores).mockRejectedValueOnce(new TypeError("damaged"));
    const text = await renderWith({
      ...SIGNED_OUT,
      authenticated: true,
      session: { subject: "local-owner", username: "Ana" },
    });
    expect(text).toContain("the desktop");
  });

  it("offers first-run setup on an unclaimed machine", async () => {
    const text = await renderWith(SIGNED_OUT, { setUp: false, setupTokenRequired: true });
    expect(text).toContain("Set up this machine");
    expect(text).toContain("Setup token");
    expect(text).not.toContain("the desktop");
  });

  it("asks for the password on a claimed machine, and signs in with it", async () => {
    const text = await renderWith(SIGNED_OUT);
    expect(text).toContain("Enter this machine's password");
    expect(text).not.toContain("the desktop");

    localSignIn.mockResolvedValue(undefined);
    getStatus.mockResolvedValue({
      ...SIGNED_OUT,
      authenticated: true,
      session: { subject: "local-owner", username: "Ana" },
    });
    const input = container.querySelector<HTMLInputElement>("#password")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "correct horse battery");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(localSignIn).toHaveBeenCalledWith("correct horse battery");
    expect(container.textContent).toContain("the desktop");
  });

  it("falls back to the sign-in form when the identity probe fails", async () => {
    getStatus.mockResolvedValue(SIGNED_OUT);
    getIdentity.mockRejectedValue(new Error("network"));
    await act(async () => {
      root.render(
        <AuthGate>
          <p>the desktop</p>
        </AuthGate>,
      );
    });
    expect(container.textContent).toContain("Enter this machine's password");
  });
});

describe("AuthGate, the desktop's reads after a new sign-in", () => {
  const ANA = { authenticated: true, session: { subject: "local-owner", username: "Ana" } };
  const bad = vi.fn<() => Promise<string>>();
  const good = vi.fn<() => Promise<string>>();

  function Read({ name, read }: { name: string; read: () => Promise<string> }) {
    const q = useQuery({ queryKey: [name], queryFn: read, retry: false });
    return (
      <p>
        {name}: {q.isError ? "failed" : q.data}
      </p>
    );
  }

  const settle = () => act(async () => new Promise((r) => setTimeout(r, 20)));

  async function desktop() {
    getStatus.mockResolvedValue(ANA);
    getIdentity.mockResolvedValue(CLAIMED);
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <AuthGate>
            <Read name="bad" read={bad} />
            <Read name="good" read={good} />
          </AuthGate>
        </QueryClientProvider>,
      );
    });
    await settle();
  }

  const sessionEnds = () => act(async () => void window.dispatchEvent(new Event("auth:unauthorized")));
  const signsIn = async () => {
    await act(async () => useAuthStore.getState().refresh());
    await settle();
  };

  beforeEach(() => {
    bad.mockReset().mockRejectedValueOnce(new Error("status 401")).mockResolvedValue("rows");
    good.mockReset().mockResolvedValue("kept");
  });
  afterEach(() => queryClient.clear());

  it("makes a failed read once more, and leaves one that had worked", async () => {
    await desktop();
    expect(container.textContent).toContain("bad: failed");
    await sessionEnds();
    expect(bad).toHaveBeenCalledTimes(1);
    await signsIn();
    expect(container.textContent).toContain("bad: rows");
    expect([bad.mock.calls.length, good.mock.calls.length]).toEqual([2, 1]);
  });

  it("leaves a read that is still under way alone", async () => {
    let answerIt = (_value: string) => {};
    bad
      .mockReset()
      .mockResolvedValueOnce("old")
      .mockRejectedValueOnce(new Error("status 401"))
      .mockImplementation(() => new Promise((resolve) => (answerIt = resolve)));
    await desktop();
    await act(async () => queryClient.refetchQueries({ queryKey: ["bad"] }));
    await act(async () => void queryClient.refetchQueries({ queryKey: ["bad"] }));
    await sessionEnds();
    await signsIn();
    expect(bad).toHaveBeenCalledTimes(3);
    await act(async () => answerIt("rows"));
    await settle();
    expect(container.textContent).toContain("bad: rows");
  });

  it("makes no read again at the tab's first sign-in", async () => {
    getStatus.mockResolvedValue(SIGNED_OUT);
    getIdentity.mockResolvedValue(CLAIMED);
    // Beside the gate: before the first sign-in there is no desktop to hold a read.
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Read name="bad" read={bad} />
          <AuthGate>
            <p>the desktop</p>
          </AuthGate>
        </QueryClientProvider>,
      );
    });
    await settle();
    getStatus.mockResolvedValue(ANA);
    await signsIn();
    expect(container.textContent).toContain("the desktop");
    expect(bad).toHaveBeenCalledTimes(1);
  });

  it("makes no read again when the screen cover is lifted", async () => {
    await desktop();
    act(() => useAuthStore.getState().lock());
    await act(async () => useAuthStore.getState().unlock());
    await signsIn();
    expect(container.textContent).toContain("bad: failed");
    expect(bad).toHaveBeenCalledTimes(1);
  });

  it("makes each read once after Log off and a new sign-in, by the new desktop", async () => {
    await desktop();
    getStatus.mockResolvedValue(SIGNED_OUT);
    act(() => useAuthStore.getState().resetToLoggedOut());
    expect(container.textContent).not.toContain("bad:");
    getStatus.mockResolvedValue(ANA);
    await signsIn();
    expect(container.textContent).toContain("bad: rows");
    expect([bad.mock.calls.length, good.mock.calls.length]).toEqual([2, 1]);
  });
});
