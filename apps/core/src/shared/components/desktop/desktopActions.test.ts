import { beforeEach, describe, expect, it, vi } from "vitest";

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("../../../lib/axios", () => ({ api: { get, put } }));

import type { AppConfig } from "../../../contract";
import { renameOnDesktop } from "./desktopActions";
import type { DesktopItem } from "./desktopFolder";

const launcher: DesktopItem = {
  kind: "launcher",
  key: "calculator.desktop",
  path: "Desktop/calculator.desktop",
  label: "Calculator",
  app: { id: "calculator", name: "Calculator" } as AppConfig,
};

const text = (name: string, comment: string) =>
  `[Desktop Entry]\nType=Application\nName=${name}\nComment=${comment}\nX-Imbatranim-App=calculator\n`;

/** The server's answer for the launcher's file; every other read is the desktop's listing. */
function launcherReads(answer: { content: string; utf8?: boolean }) {
  get.mockImplementation((path: string) => Promise.resolve({ data: path === "/files/content" ? answer : [] }));
}

describe("renaming a launcher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    put.mockResolvedValue({ data: {} });
  });

  it("writes nothing when the file isn't UTF-8", async () => {
    launcherReads({ content: text("Calculator", "Pentru \ufffdnv\ufffd\ufffdare"), utf8: false });
    await expect(renameOnDesktop(launcher, "Sums")).rejects.toThrow("not UTF-8");
    expect(put).not.toHaveBeenCalled();
  });

  it.each([
    ["says it is UTF-8", { utf8: true }],
    ["doesn't say", {}],
  ])("changes only the name when the server %s", async (_what, said) => {
    launcherReads({ content: text("Calculator", "Pentru \u00eenv\u0103\u021bare"), ...said });
    await expect(renameOnDesktop(launcher, " Sums ")).resolves.toBeNull();
    expect(put.mock.calls).toEqual([
      [
        "/files/content",
        {
          root: "home",
          path: "Desktop/calculator.desktop",
          content: text("Sums", "Pentru \u00eenv\u0103\u021bare"),
        },
      ],
    ]);
  });
});
