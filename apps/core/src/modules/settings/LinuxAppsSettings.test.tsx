// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SystemProvider, type SystemHandle } from "@imbatranim/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { get, post, reloadLinuxLaunchers } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  reloadLinuxLaunchers: vi.fn(),
}));
vi.mock("../../lib/axios", () => ({ api: { get, post } }));
vi.mock("../linux-windows/launchers", () => ({ reloadLinuxLaunchers }));

import { required } from "../../shared/lib/required";
import { LinuxAppsSettings } from "./LinuxAppsSettings";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const system = {
  windowId: "settings",
  window: { isVisible: () => true },
  on: () => () => undefined,
  notify: vi.fn(),
} as unknown as SystemHandle;

const job = (id: number, action: string, target: string, state: string) => ({
  id,
  action,
  target,
  state,
  phase: null,
  log: "",
  error: null,
});
const XTERM = { name: "xterm", attr: "xterm", version: "410" };
const MOUSEPAD = { name: "mousepad", attr: "mousepad", version: "0.7.0" };

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
/** What the server has now. A test changes it when "the job" ends. */
let server: { installed: object[]; job: () => Promise<object | null> };

const asked = (path: string) => get.mock.calls.filter(([p]) => p === path).length;
const listed = () =>
  [...container.querySelectorAll("[data-linux-installed]")].map((row) => row.getAttribute("data-linux-installed"));
const turn = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));

/** Goes on once `check` passes. Answers and their renders take a few turns, more on a busy machine. */
async function until(check: () => void) {
  for (let i = 0; i < 400; i++) {
    try {
      return check();
    } catch {
      await turn();
    }
  }
  check();
}
const removeButton = (inside: string) =>
  required(
    [...document.querySelectorAll<HTMLButtonElement>(`${inside} button`)].find((b) => b.textContent === "Remove"),
    `Remove in ${inside}`,
  );

beforeEach(() => {
  vi.clearAllMocks();
  server = { installed: [XTERM, MOUSEPAD], job: () => Promise.resolve(null) };
  get.mockImplementation(async (path: string) => {
    if (path === "/linux-apps") return { data: { available: true, index: "ready" } };
    if (path === "/linux-apps/job") return { data: { job: await server.job() } };
    if (path === "/linux-apps/store") return { data: { bytes: 0 } };
    return { data: server.installed };
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function open() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <SystemProvider system={system}>
        <QueryClientProvider client={client}>
          <LinuxAppsSettings />
        </QueryClientProvider>
      </SystemProvider>,
    );
  });
  await until(() => expect(listed()).toEqual(["xterm", "mousepad"]));
}

async function removeXterm() {
  await act(async () => removeButton('[data-linux-installed="xterm"]').click());
  await act(async () => removeButton('[role="alertdialog"]').click());
}

describe("Settings → Linux apps: after a job", () => {
  it.each([
    ["with a job before it", job(3, "install", "xterm", "done")],
    ["with none before it", null],
  ])("a removal that is over at the first look leaves the list and Start, %s", async (_when, earlier) => {
    server.job = () => Promise.resolve(earlier);
    await open();
    await until(() => expect(client.getQueryData(["linux-apps", "job"])).toEqual(earlier));
    post.mockImplementation(() => {
      server.installed = [MOUSEPAD];
      server.job = () => Promise.resolve(job(4, "remove", "xterm", "done"));
      return Promise.resolve({ data: job(4, "remove", "xterm", "running") });
    });
    await removeXterm();
    await until(() => expect(listed()).toEqual(["mousepad"]));
    expect(asked("/linux-apps/store")).toBe(2);
    expect(reloadLinuxLaunchers).toHaveBeenCalledTimes(1);
  });

  it("the answer to the button's request is the job the pane shows", async () => {
    const held: ((j: object) => void)[] = [];
    server.job = () => new Promise((resolve) => held.push(resolve));
    await open();
    post.mockImplementation(() => {
      server.installed = [MOUSEPAD];
      return Promise.resolve({ data: job(1, "remove", "xterm", "running") });
    });
    await removeXterm();
    await until(() => expect(container.querySelector("[data-linux-job]")?.textContent).toBe("Removing xterm…"));
    expect(listed()).toEqual(["xterm", "mousepad"]);

    await act(async () => held.forEach((answer) => answer(job(1, "remove", "xterm", "done"))));
    await until(() => expect(listed()).toEqual(["mousepad"]));
    expect(container.querySelector("[data-linux-job]")?.textContent).toBe("Removing xterm: done");
  });

  it("a job that another tab started and ended counts once", async () => {
    server.job = () => Promise.resolve(job(3, "install", "xterm", "done"));
    await open();
    await until(() => expect(client.getQueryData(["linux-apps", "job"])).toMatchObject({ id: 3 }));
    server = { installed: [MOUSEPAD], job: () => Promise.resolve(job(4, "remove", "xterm", "done")) };
    const look = () => act(async () => void (await client.refetchQueries({ queryKey: ["linux-apps", "job"] })));
    await look();
    await until(() => expect(listed()).toEqual(["mousepad"]));
    await look();
    for (let i = 0; i < 5; i++) await turn();
    expect(asked("/linux-apps/installed")).toBe(2);
    expect(reloadLinuxLaunchers).toHaveBeenCalledTimes(1);
  });

  it("the job that is there when the pane opens doesn't read the lists twice", async () => {
    server.job = () => Promise.resolve(job(3, "install", "xterm", "done"));
    await open();
    await until(() => expect(client.getQueryData(["linux-apps", "job"])).toMatchObject({ id: 3 }));
    for (let i = 0; i < 5; i++) await turn();
    expect(asked("/linux-apps/job")).toBe(1);
    expect(asked("/linux-apps/installed")).toBe(1);
    expect(asked("/linux-apps/store")).toBe(1);
    expect(reloadLinuxLaunchers).not.toHaveBeenCalled();
  });
});
