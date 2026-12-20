import { describe, expect, it } from "vitest";
import { snapshotName } from "./updates";

describe("snapshotName", () => {
  it("names a snapshot in the section's words", () => {
    expect(snapshotName("nixos-26.11.2320.c56a87d8e41c")).toBe("NixOS 26.11, build 2320 (c56a87d8)");
    expect(snapshotName("nixos-26.05.13446.7dcdd87373d7")).toBe("NixOS 26.05, build 13446 (7dcdd873)");
  });

  it("shows a snapshot it can't read as it is", () => {
    expect(snapshotName("nixos-unstable")).toBe("nixos-unstable");
    expect(snapshotName("")).toBe("");
  });
});
