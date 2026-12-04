import { describe, expect, it } from "vitest";
import { isLauncherFile, launcherApp } from "./launcherFile";

describe("launcherApp", () => {
  it("reads the app a launcher names", () => {
    expect(launcherApp("[Desktop Entry]\nType=Application\nName=Notepad\nX-Imbatranim-App=notepad\n")).toBe("notepad");
    expect(launcherApp("# hand made\r\n[Desktop Entry]\r\nX-Imbatranim-App = linux:firefox \r\n")).toBe(
      "linux:firefox",
    );
  });

  it("is null for a desktop entry that names no app, or names it outside the Desktop Entry group", () => {
    expect(launcherApp("[Desktop Entry]\nName=Firefox\nExec=firefox %u\n")).toBeNull();
    expect(launcherApp("[Desktop Action new]\nX-Imbatranim-App=notepad\n")).toBeNull();
    expect(launcherApp("X-Imbatranim-App=notepad\n")).toBeNull();
    expect(launcherApp("[Desktop Entry]\nX-Imbatranim-App=\n")).toBeNull();
  });

  it("knows a launcher by its name", () => {
    expect(isLauncherFile("notepad.desktop")).toBe(true);
    expect(isLauncherFile("Notes.DESKTOP")).toBe(true);
    expect(isLauncherFile("desktop.txt")).toBe(false);
  });
});
