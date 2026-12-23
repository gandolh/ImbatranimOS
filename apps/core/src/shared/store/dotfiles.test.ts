// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { DOTFILE_KEYS, prefsStorage } from "../../lib/prefs";
import { rehydrateDotfileStores } from "./dotfiles";
import { useLinuxAppsPrefs } from "./keyboardLayout";

/** A dotfile with no store: `retiredApps.ts` reads it itself. */
const WITHOUT_STORE = "imbatranimos:app-id-migrations";

describe("reading the dotfile stores again", () => {
  it("reads every dotfile that has a store", async () => {
    const read = vi.spyOn(prefsStorage, "getItem");
    await rehydrateDotfileStores();
    const keys = new Set(read.mock.calls.map(([key]) => key));
    expect([...keys].sort()).toEqual(DOTFILE_KEYS.filter((key) => key !== WITHOUT_STORE).sort());
    read.mockRestore();
  });

  it("gives Linux apps the layout the server holds", async () => {
    localStorage.clear();
    prefsStorage.setItem("imbatranimos:linux-apps", '{"state":{"keyboardLayout":"ro"},"version":0}');
    await rehydrateDotfileStores();
    expect(useLinuxAppsPrefs.getState().keyboardLayout).toBe("ro");
  });
});
