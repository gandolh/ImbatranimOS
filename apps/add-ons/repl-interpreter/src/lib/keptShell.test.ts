import { describe, expect, it } from "vitest";
import { inFolder, keptShell } from "./keptShell";

describe("what a Terminal's window keeps", () => {
  it("is the shell's token, with the folder it is in once that is known", () => {
    expect(keptShell("token-1")).toEqual({ token: "token-1", folder: null });
    expect(inFolder("token-1", "/srv/my files")).toBe("token-1 /srv/my files");
    expect(keptShell("token-1 /srv/my files")).toEqual({ token: "token-1", folder: "/srv/my files" });
    expect(inFolder("token-1 /srv/my files", "/srv")).toBe("token-1 /srv");
    expect(keptShell(null)).toBeNull();
  });

  it("is the token alone when the folder's name is too long to keep", () => {
    expect(inFolder("token-1 /srv", `/srv/${"x".repeat(600)}`)).toBe("token-1");
  });
});
