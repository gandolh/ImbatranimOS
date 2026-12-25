// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../../lib/axios", () => ({ api: { get, post } }));
vi.mock("../linux-windows/launchers", () => ({ reloadLinuxLaunchers: vi.fn() }));

import { UpdatesSettings } from "./UpdatesSettings";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const system = {
  windowId: "settings",
  window: { isVisible: () => true },
  on: () => () => undefined,
  notify: vi.fn(),
} as unknown as SystemHandle;

const A = {
  release: "nixos-26.05",
  snapshot: "nixos-26.05.13446.7dcdd87373d7",
  commit: "7dcdd87373d72e7a2173e4db02e20d3d7f495cfd",
};
const B = {
  release: "nixos-26.05",
  snapshot: "nixos-26.05.13627.c56a87d8e41c",
  commit: "c56a87d8e41ce69bd2af57eb35dcc117a9dfca33",
};
const R = {
  release: "nixos-26.11",
  snapshot: "nixos-26.11.2320.ff8c1669a92f",
  commit: "ff8c1669a92f2e940794464130164ea73ed8c9a6",
};
const S = {
  release: "nixos-26.11",
  snapshot: "nixos-26.11.2400.0123456789ab",
  commit: "0123456789ab" + "c".repeat(28),
};

let container: HTMLDivElement;
let root: Root;
let updates: unknown;

beforeEach(() => {
  vi.clearAllMocks();
  updates = {
    available: true,
    current: { ...A, fromImage: true },
    previous: null,
    checkedAt: null,
    rebuild: null,
    update: null,
    upgrade: null,
  };
  get.mockImplementation((path: string) =>
    Promise.resolve({ data: path === "/linux-apps/updates" ? updates : { job: null } }),
  );
  post.mockResolvedValue({ data: {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function render() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <SystemProvider system={system}>
        <QueryClientProvider client={client}>
          <UpdatesSettings />
        </QueryClientProvider>
      </SystemProvider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

const button = (label: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === label);
const dialog = () => document.querySelector('[role="alertdialog"]');
const dialogButton = (label: string) =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find((b) => b.textContent === label);
const offerTitles = () =>
  [...container.querySelectorAll("[data-linux-offer]")].map((o) => o.querySelector("p")?.textContent);
const CLOSE_FIRST = "Close your Linux apps before you start: the rebuild needs the memory they use.";

describe("Settings → Updates", () => {
  it("shows the release, and checks on the button", async () => {
    await render();
    expect(container.textContent).toContain("NixOS 26.05, build 13446 (7dcdd873)");
    expect(container.textContent).toContain("Not checked yet");
    await act(async () => button("Check for updates")!.click());
    expect(post).toHaveBeenCalledWith("/linux-apps/updates/check", {});
  });

  it("lists the apps an update changes, a newer release apart, and Go back", async () => {
    updates = {
      ...(updates as object),
      checkedAt: Date.now(),
      update: {
        ...B,
        changes: [{ name: "firefox", from: "159.0", to: "159.0.1" }],
        missing: [],
        rebuilt: 2,
      },
      upgrade: {
        release: "nixos-26.11",
        snapshot: `nixos-26.11.10.${"e".repeat(12)}`,
        commit: "e".repeat(40),
        changes: [],
        missing: ["oldtool"],
        rebuilt: 0,
      },
      previous: B,
    };
    await render();
    expect(container.textContent).toContain("Updates are available");
    const change = container.querySelector('[data-linux-change="firefox"]');
    expect(change?.textContent).toBe("firefox159.0159.0.1");
    expect(container.textContent).toContain("2 other apps rebuilt with fixes");
    expect(container.textContent).toContain("Upgrade to NixOS 26.11");
    expect(container.textContent).toContain("so it stays as it is: oldtool");
    expect(button("Update")).toBeDefined();
    expect(button("Upgrade")).toBeDefined();
    expect(container.querySelector(`[data-linux-previous="${B.snapshot}"]`)).not.toBeNull();
    expect(button("Go back")).toBeDefined();
    expect(container.textContent).toContain("keep running their old build");
  });

  it("offers a rebuild when the apps were built on another pin, and runs it after asking to close them", async () => {
    updates = {
      ...(updates as object),
      current: { ...R, fromImage: true },
      checkedAt: Date.now(),
      rebuild: { ...R, changes: [{ name: "firefox", from: "159.0", to: "162.0" }], missing: [], rebuilt: 2 },
    };
    await render();
    expect(container.querySelector("[data-linux-updates-state]")?.textContent).toBe("Updates are available");
    expect(offerTitles()).toEqual(["Rebuild on NixOS 26.11, build 2320 (ff8c1669)"]);
    const card = container.querySelector(`[data-linux-offer="${R.snapshot}"]`);
    expect(card?.textContent?.match(/build 2320/g)).toHaveLength(1);
    expect(card?.querySelector('[data-linux-change="firefox"]')?.textContent).toBe("firefox159.0162.0");
    expect(card?.textContent).toContain("2 other apps rebuilt with fixes");

    await act(async () => button("Rebuild")!.click());
    expect(dialog()?.textContent).toContain("Rebuild Linux apps?");
    expect(dialog()?.textContent).toContain(
      "Every installed Linux app is rebuilt on NixOS 26.11, build 2320 (ff8c1669).",
    );
    expect(dialog()?.textContent).toContain(CLOSE_FIRST);
    expect(dialog()?.textContent).not.toContain("go back");
    expect(post).not.toHaveBeenCalled();
    await act(async () => dialogButton("Rebuild")!.click());
    expect(post).toHaveBeenCalledWith("/linux-apps/updates/move", {
      kind: "rebuild",
      commit: R.commit,
      session: expect.any(String),
    });
  });

  it("puts the rebuild before an update and an upgrade, and asks for the apps closed before each", async () => {
    updates = {
      ...(updates as object),
      current: { ...R, fromImage: true },
      checkedAt: Date.now(),
      rebuild: { ...R, changes: [{ name: "firefox", from: "159.0", to: "162.0" }], missing: [], rebuilt: 0 },
      update: { ...S, changes: [], missing: [], rebuilt: 1 },
      upgrade: {
        release: "nixos-27.05",
        snapshot: `nixos-27.05.10.${"e".repeat(12)}`,
        commit: "e".repeat(40),
        changes: [],
        missing: [],
        rebuilt: 1,
      },
    };
    await render();
    expect(offerTitles()).toEqual([
      "Rebuild on NixOS 26.11, build 2320 (ff8c1669)",
      "Fixes for NixOS 26.11",
      "Upgrade to NixOS 27.05",
    ]);
    for (const [action, confirmLabel] of [
      ["Update", "Update"],
      ["Upgrade", "Upgrade"],
    ]) {
      await act(async () => button(action)!.click());
      expect(dialog()?.textContent).toContain(CLOSE_FIRST);
      expect(dialog()?.textContent).toContain("You can go back afterwards.");
      await act(async () => dialogButton("Cancel")!.click());
      expect(dialogButton(confirmLabel)).toBeUndefined();
    }
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    ["go-back", A.snapshot, "Back on NixOS 26.05, build 13446 (7dcdd873)"],
    ["rebuild", R.snapshot, "Rebuilt on NixOS 26.11, build 2320 (ff8c1669)"],
    ["update", B.snapshot, "Now on NixOS 26.05, build 13627 (c56a87d8)"],
    ["upgrade", S.snapshot, "Now on NixOS 26.11, build 2400 (01234567)"],
  ])("titles a finished %s in the section's words", async (action, target, title) => {
    const job = { id: 7, action, target, state: "done", phase: null, log: "", error: null };
    get.mockImplementation((path: string) =>
      Promise.resolve({ data: path === "/linux-apps/updates" ? updates : { job } }),
    );
    await render();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(container.querySelector('[data-linux-update-job="done"]')?.textContent).toBe(title);
  });

  it("reads the offers again after a check that is over before anyone looked", async () => {
    const turns = async (ready: () => boolean) => {
      for (let turn = 0; turn < 400 && !ready(); turn++) {
        await act(async () => {
          await new Promise((r) => setTimeout(r, 5));
        });
      }
    };
    const job = { id: 1, action: "check", target: "", phase: null, log: "" };
    const held: ((answer: object) => void)[] = [];
    get.mockImplementation((path: string) =>
      path === "/linux-apps/updates"
        ? Promise.resolve({ data: updates })
        : new Promise((resolve) => {
            held.push(resolve);
          }),
    );
    updates = { ...(updates as object), update: { ...B, changes: [], missing: [], rebuilt: 1 } };
    await render();
    expect(offerTitles()).toEqual(["Fixes for NixOS 26.05"]);

    post.mockImplementation(() => {
      updates = { ...(updates as object), update: null };
      return Promise.resolve({ data: { ...job, state: "running", error: null } });
    });
    await act(async () => button("Check for updates")!.click());
    await turns(() => container.textContent.includes("Checking for updates…"));
    const failed = { ...job, state: "failed", error: "channels.nixos.org did not answer" };
    await act(async () => held.forEach((answer) => answer({ data: { job: failed } })));
    await turns(() => offerTitles().length === 0);
    expect(container.querySelector('[data-linux-update-job="failed"]')?.textContent).toContain("did not answer");
    expect(offerTitles()).toEqual([]);
  });

  it("says so when the machine has no Linux apps", async () => {
    updates = { ...(updates as object), available: false, current: null };
    await render();
    expect(container.textContent).toContain("Linux apps aren't available on this machine");
    expect(button("Check for updates")).toBeUndefined();
  });
});
