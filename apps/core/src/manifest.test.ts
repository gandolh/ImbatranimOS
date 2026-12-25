import { describe, expect, it } from "vitest";
import type { AddonManifest } from "./contract";
import { APP_REGISTRY } from "./manifest";
import { appsSource } from "./shared/commands/appsSource";
import { COMMAND_SOURCES } from "./shared/commands/CommandSourcesRegistry";
import "./shared/commands/coreSources";
import { filesSource } from "./shared/commands/filesSource";
import { recentFilesSource } from "./shared/commands/recentFilesSource";

describe("the built-in command sources", () => {
  it("are all in the registry", () => {
    const declared = [
      ...[appsSource, filesSource, recentFilesSource].map((source) => ({ owner: "The shell", source })),
      ...APP_REGISTRY.flatMap((app: AddonManifest) =>
        (app.commandSources ?? []).map((source) => ({ owner: app.name, source })),
      ),
    ];
    expect(declared.map(({ owner }) => owner)).toContain("Terminal");
    const missing = declared
      .filter(({ source }) => !COMMAND_SOURCES.includes(source))
      .map(({ owner, source }) => `${owner} has a source with the group "${source.group}"`);
    expect(
      missing,
      "another source has the same group already, so the results of these never show. " +
        "Give the group another name, or make one source of the two",
    ).toEqual([]);
  });
});
