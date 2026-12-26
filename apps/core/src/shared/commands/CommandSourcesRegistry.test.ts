// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/axios", () => ({ api: { get: () => Promise.resolve({ data: [] }) } }));

import "../../manifest";
import { appOfItem, type CommandSource } from "./CommandSourcesRegistry";
import { registerAppSources, unregisterAppSources } from "./coreSources";

const source = (group: string): CommandSource => ({ group, search: () => Promise.resolve([]), activate() {} });
const result = (group: string) => ({ id: "x", label: "x", group });

describe("the app a result's command acts in", () => {
  it("is the built-in app whose manifest has the source, and none for core's own results", () => {
    expect(appOfItem(result("Terminal"))).toBe("terminal");
    for (const group of ["Apps", "Files", "Recent files", "Nobody's"]) {
      expect(appOfItem(result(group)), group).toBeUndefined();
    }
  });

  it("is the installed app while its sources are there, and never one whose group was taken", () => {
    registerAppSources("todo", [source("Tasks"), source("Terminal")]);
    expect(appOfItem(result("Tasks"))).toBe("todo");
    expect(appOfItem(result("Terminal"))).toBe("terminal");
    unregisterAppSources("todo");
    expect(appOfItem(result("Tasks"))).toBeUndefined();
    registerAppSources("lists", [source("Tasks")]);
    expect(appOfItem(result("Tasks"))).toBe("lists");
    unregisterAppSources("lists");
  });
});
