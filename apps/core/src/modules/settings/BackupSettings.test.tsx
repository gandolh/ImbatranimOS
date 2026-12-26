// @vitest-environment jsdom
import { act } from "react";
import { AxiosError, AxiosHeaders, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

/** Type RESTORE and press the button. */
const confirm = async () => {
  const word = container.querySelector<HTMLInputElement>("#restore-confirm")!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(word, "RESTORE");
    word.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const button = [...container.querySelectorAll("button")].find((b) => b.textContent === "Restore and reload")!;
  await act(async () => button.click());
};

const restore = async () => {
  await choose();
  await confirm();
  return useNotificationStore.getState().notifications[0];
};

const config: InternalAxiosRequestConfig = { headers: new AxiosHeaders() };
const errorOf = (status: number, data: unknown) => {
  const response: AxiosResponse = { status, statusText: "", data, headers: {}, config };
  return new AxiosError(`status ${status}`, "ERR", config, undefined, response);
};
/** The backup can be uploaded, and each try to restore it ends in the next of these. */
const failWith = (...errors: AxiosError[]) =>
  post.mockImplementation((path: string) => {
    const error = path === "/backup/restore/inspect" ? undefined : errors.shift();
    if (error) return Promise.reject(error);
    return Promise.resolve({ data: path === "/backup/restore/inspect" ? preview : answer });
  });
const applied = () => post.mock.calls.filter(([path]) => path === "/backup/restore/apply").map(([, body]) => body);
const box = () => container.querySelector<HTMLInputElement>("#restore-confirm");
const buttonNamed = (name: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === name);

const FULL = "The disk filled up while restoring.";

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

describe("after a restore that failed", () => {
  beforeEach(() => {
    post.mockClear();
    answer = { restored: ["Documents"] };
  });

  it("keeps the box with an empty field when the server still has the backup, and restores it without an upload", async () => {
    failWith(errorOf(413, { statusCode: 413, message: FULL, retry: true }));

    await restore();

    expect(container.textContent).toContain(FULL);
    expect(container.textContent).toContain("Documentsreplaces what is there now");
    expect(box()?.value).toBe("");
    expect(buttonNamed("Restore and reload")?.disabled).toBe(true);
    expect(buttonNamed("Cancel")?.disabled).toBe(false);

    await confirm();

    expect(container.textContent).not.toContain(FULL);
    expect(useNotificationStore.getState().notifications.map((n) => n.title)).toContain("Restore complete");
    const again = { id: "upload-1", confirm: "RESTORE" };
    expect(applied()).toEqual([again, again]);
    expect(post.mock.calls.filter(([path]) => path === "/backup/restore/inspect")).toHaveLength(1);
  });

  it("closes the box when the server has the backup no more", async () => {
    failWith(errorOf(400, { statusCode: 400, message: "That backup's database is damaged" }));

    await restore();

    expect(container.textContent).toContain("That backup's database is damaged");
    expect(box()).toBeNull();
    expect(buttonNamed("Restore and reload")).toBeUndefined();
  });

  it("closes the box at the second failure when only that one is the backup's own", async () => {
    failWith(
      errorOf(413, { statusCode: 413, message: FULL, retry: true }),
      errorOf(404, { statusCode: 404, message: "That upload has expired" }),
    );

    await restore();
    await confirm();

    expect(container.textContent).toContain("That upload has expired");
    expect(box()).toBeNull();
  });
});

it("lets a person try a backup that didn't fit when it was uploaded", async () => {
  post.mockClear();
  answer = { restored: ["Documents"] };
  post.mockImplementation((path: string) =>
    Promise.resolve({ data: path === "/backup/restore/inspect" ? { ...preview, fits: false } : answer }),
  );

  await choose();
  expect(container.textContent).toContain("Free some space first.");
  expect(buttonNamed("Restore and reload")?.disabled).toBe(true);
  await confirm();

  expect(applied()).toEqual([{ id: "upload-1", confirm: "RESTORE" }]);
});

describe("when the request is cut", () => {
  const PROXY_PAGE = "<html><h1>504 Gateway Time-out</h1></html>";
  /** No answer at all. */
  const nothing = new AxiosError("Network Error", "ERR_NETWORK", config);
  const serverSays = (statusCode: number, message: string) => ({ statusCode, message });

  /** What each question gets, in this order: an error, or a status with its body, as axios would take it. */
  let answers: (AxiosError | [number, unknown] | "hangs")[];
  let asked: string[];

  const cutWith = (err: unknown) =>
    post.mockImplementation((path: string) =>
      path === "/backup/restore/inspect" ? Promise.resolve({ data: preview }) : Promise.reject(err),
    );
  const later = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
  const told = () => useNotificationStore.getState().notifications.map((n) => `${n.title}: ${n.body}`);
  const button = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Restore and reload");

  beforeEach(() => {
    answers = [];
    asked = [];
    post.mockClear();
    get.mockImplementation((path: string, how?: { validateStatus?: (status: number) => boolean; timeout?: number }) => {
      asked.push(path);
      const answer = answers.shift() ?? [200, { state: "running" }];
      if (answer === "hangs") {
        return new Promise((_, reject) => {
          if (how?.timeout) setTimeout(() => reject(new AxiosError("timeout", "ECONNABORTED", config)), how.timeout);
        });
      }
      if (answer instanceof AxiosError) return Promise.reject(answer);
      const [status, data] = answer;
      const taken = how?.validateStatus?.(status) ?? (status >= 200 && status < 300);
      return taken ? Promise.resolve({ status, data }) : Promise.reject(errorOf(status, data));
    });
  });

  it.each([
    ["nothing came back", nothing],
    ["a proxy answered with its own page", errorOf(504, PROXY_PAGE)],
    ["a proxy answered with nothing in it", errorOf(502, "")],
  ])("asks every two seconds, and shows what it shows during a restore: %s", async (_, err) => {
    cutWith(err);

    await restore();
    await later(1999);
    expect(asked).toEqual([]);
    await later(1);
    expect(asked).toEqual(["/backup/restore/upload-1"]);
    await later(4000);

    expect(asked).toHaveLength(3);
    expect(told()).toEqual([]);
    expect(button()?.disabled).toBe(true);
    expect(button()?.querySelector("svg")?.getAttribute("class")).toContain("animate-spin");
    expect(post.mock.calls.filter(([path]) => path === "/backup/restore/apply")).toHaveLength(1);
  });

  it("takes a 401 for the end, because a restore ends every session, and loads the page again", async () => {
    cutWith(nothing);
    answers = [
      [200, { state: "running" }],
      [401, serverSays(401, "Session is not active")],
    ];
    const reload = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, reload } });

    await restore();
    await later(4000);

    expect(told()).toEqual([expect.stringMatching(/^Restore complete: The folders .* taken with\.$/)]);
    await later(1499);
    expect(reload).not.toHaveBeenCalled();
    await later(1);
    expect(reload).toHaveBeenCalledOnce();
    await later(10_000);
    expect(asked).toHaveLength(2);
  });

  it("names the folder with the files that could not go back when it still can ask", async () => {
    cutWith(nothing);
    answers = [[200, { state: "done", result: { restored: [], keptIn: ".imbatranim-rollback-1" } }]];

    await restore();
    await later(2000);

    expect(told()).toEqual([expect.stringContaining("They are in .imbatranim-rollback-1, in your home folder.")]);
  });

  it("says why it failed, in the server's words, and asks no more", async () => {
    cutWith(errorOf(504, PROXY_PAGE));
    answers = [[200, { state: "failed", message: "The disk filled up while restoring." }]];

    await restore();
    await later(2000);

    expect(told()).toEqual(["Restore failed: The disk filled up while restoring."]);
    expect(container.textContent).toContain("The disk filled up while restoring.");
    await later(10_000);
    expect(asked).toHaveLength(1);
  });

  it.each([
    ["keeps the box when the server still has the backup", { retry: true }, true],
    ["closes the box when it has the backup no more", {}, false],
  ])("%s after a failure", async (_, retry, open) => {
    cutWith(nothing);
    answers = [[200, { state: "failed", message: FULL, ...retry }]];

    await restore();
    await later(2000);

    expect(container.textContent).toContain(FULL);
    expect(box() !== null).toBe(open);
    expect(box()?.value ?? "").toBe("");
  });

  it("asks again when an answer isn't the server's own", async () => {
    cutWith(nothing);
    answers = [
      nothing,
      [502, PROXY_PAGE],
      [404, PROXY_PAGE],
      [200, PROXY_PAGE],
      [200, ""],
      [500, serverSays(500, "x")],
    ];

    await restore();
    await later(12_000);

    expect(asked).toHaveLength(6);
    expect(told()).toEqual([]);
  });

  it("asks again when a proxy's own sign-in answers 401, and takes no word of it for the end", async () => {
    cutWith(nothing);
    answers = [
      [401, PROXY_PAGE],
      [401, ""],
      [401, { message: "Sign in to the network" }],
      [200, { state: "failed", message: FULL }],
    ];

    await restore();
    await later(6000);
    expect(told()).toEqual([]);
    await later(2000);

    expect(asked).toHaveLength(4);
    expect(told()).toEqual([`Restore failed: ${FULL}`]);
  });

  it("ends with the server's own 503, in its words, because it can't go on", async () => {
    const closed = "System storage needs attention: a restore did not finish. Your files are in .imbatranim-rollback-1";
    cutWith(nothing);
    answers = [
      [503, PROXY_PAGE],
      [503, serverSays(503, closed)],
    ];

    await restore();
    await later(4000);

    expect(told()).toEqual([`Restore failed: ${closed}`]);
    expect(container.textContent).toContain(closed);
    expect(box()).toBeNull();
    await later(10_000);
    expect(asked).toHaveLength(2);
  });

  describe("and the server is silent", () => {
    const MINUTE = 60_000;
    const SILENT = "The server doesn't answer. Reload this page to see what became of the restore.";
    /** What the next `n` questions get. */
    const next = (n: number, answer: (typeof answers)[number]) =>
      answers.push(...Array.from({ length: n }, () => answer));

    it.each<[string, (typeof answers)[number]]>([
      ["no connection", nothing],
      ["a proxy's page", [502, PROXY_PAGE]],
      ["a proxy's sign-in", [401, PROXY_PAGE]],
      ["a question that hangs", "hangs"],
    ])("ends after five minutes, and not before: %s", async (_, answer) => {
      cutWith(nothing);
      next(200, answer);

      await restore();
      await later(5 * MINUTE - 1);
      expect(told()).toEqual([]);
      expect(button()?.disabled).toBe(true);
      await later(1);

      expect(told()).toEqual([`Restore failed: ${SILENT}`]);
      expect(container.textContent).toContain(SILENT);
      expect(box()).toBeNull();
      const before = asked.length;
      await later(MINUTE);
      expect(asked).toHaveLength(before);
    });

    it.each<[string, (typeof answers)[number]]>([
      ["it runs", [200, { state: "running" }]],
      ["an error of its own", [500, serverSays(500, "x")]],
    ])("counts the five minutes anew from each answer of the server: %s", async (_, answer) => {
      cutWith(nothing);
      next(120, nothing);
      next(1, answer);
      next(150, nothing);

      await restore();
      await later(242_000 + 5 * MINUTE - 1);
      expect(told()).toEqual([]);
      await later(1);

      expect(told()).toEqual([`Restore failed: ${SILENT}`]);
    });

    it("never ends while the server says that it runs", async () => {
      cutWith(nothing);

      await restore();
      await later(30 * MINUTE);

      expect(told()).toEqual([]);
      expect(asked).toHaveLength(900);
    });
  });

  it("doesn't show the end of the first try as that of the second, whose request never got there", async () => {
    // What the server remembers: the last try that it got.
    let known: { attempt: unknown; message: string } | undefined;
    const lost = [false, true, false];
    post.mockImplementation((path: string, _: unknown, how?: { params?: { attempt?: unknown } }) => {
      if (path === "/backup/restore/inspect") return Promise.resolve({ data: preview });
      if (!lost.shift()) known = { attempt: how?.params?.attempt, message: known ? "The disk broke." : FULL };
      return Promise.reject(nothing);
    });
    get.mockImplementation((_: string, how?: { params?: { attempt?: unknown } }) =>
      known && known.attempt === how?.params?.attempt
        ? Promise.resolve({ status: 200, data: { state: "failed", message: known.message, retry: true } })
        : Promise.reject(errorOf(404, { ...serverSays(404, "No such restore"), retry: true })),
    );

    await restore();
    await later(2000);
    expect(told()).toEqual([`Restore failed: ${FULL}`]);
    await confirm();
    await later(2000);

    expect(told()[0]).toBe("Restore failed: The restore failed");
    expect(container.textContent).not.toContain(FULL);
    expect(box()?.value).toBe("");
    await confirm();
    await later(2000);
    expect(told()[0]).toBe("Restore failed: The disk broke.");
  });

  it("has failed when the server doesn't know of it, because it was started anew", async () => {
    cutWith(nothing);
    answers = [nothing, [404, serverSays(404, "No such restore")]];

    await restore();
    await later(4000);

    expect(told()).toEqual(["Restore failed: The restore failed"]);
  });
});

it.each([
  ["answers", undefined],
  ["fails with the server's own words", { statusCode: 413, message: "Free some space and try again." }],
])("asks nothing when the request %s", async (_, body) => {
  answer = { restored: ["Documents"] };
  if (body !== undefined) {
    const response = { status: 413, statusText: "", data: body, headers: {}, config: { headers: new AxiosHeaders() } };
    post.mockImplementation((path: string) =>
      path === "/backup/restore/inspect"
        ? Promise.resolve({ data: preview })
        : Promise.reject(new AxiosError("status 413", "ERR", response.config, undefined, response)),
    );
  }
  get.mockClear();

  const said = await restore();
  await act(async () => vi.advanceTimersByTimeAsync(1000));

  expect(said.body).toContain(body?.message ?? "are back in place");
  expect(get).not.toHaveBeenCalled();
});
