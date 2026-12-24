// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { manifest } from "../index";
import { loadNotifyLong } from "./commandNotify";
import { loadScreenReader, onScreenReaderChange, screenReaderSwitchSource } from "./screenReader";

const find = (query: string) => screenReaderSwitchSource.search(query, { http: undefined as never });
const flip = async () => {
  const [item] = await find("screen reader");
  screenReaderSwitchSource.activate(item);
};

beforeEach(() => localStorage.clear());

describe("the switch for screen readers", () => {
  it("is off until turned on, says which, and is kept in this browser", async () => {
    expect(loadScreenReader()).toBe(false);
    expect(await find("screen reader")).toMatchObject([
      { group: "Terminal", label: "Screen reader support in the Terminal: off", subtitle: "Turn it on" },
    ]);

    await flip();
    expect(loadScreenReader()).toBe(true);
    expect(localStorage.getItem("imbatranim:terminal:screen-reader")).toBe("on");
    expect(await find("screen reader")).toMatchObject([
      { label: "Screen reader support in the Terminal: on", subtitle: "Turn it off" },
    ]);

    await flip();
    expect(loadScreenReader()).toBe(false);
    expect(localStorage.length).toBe(0);
  });

  it("is found by each of its words, and stays out of searches it doesn't match", async () => {
    for (const query of ["screen reader", "accessibility", "terminal", "voice", "Terminal VOICE"]) {
      expect(await find(query), query).toHaveLength(1);
    }
    for (const query of ["calendar", "terminal calendar", ""]) {
      expect(await find(query), query).toEqual([]);
    }
  });

  it("leaves another switch's row alone", () => {
    screenReaderSwitchSource.activate({ id: "terminal:notify-long-commands", group: "Terminal", label: "" });
    expect(loadScreenReader()).toBe(false);
  });

  it("tells every listener of a change here and in another tab, until it stops listening", async () => {
    const heard: string[] = [];
    const stopFirst = onScreenReaderChange(() => heard.push(`first ${loadScreenReader()}`));
    const stopSecond = onScreenReaderChange(() => heard.push(`second ${loadScreenReader()}`));
    await flip();
    expect(heard).toEqual(["first true", "second true"]);

    stopFirst();
    localStorage.removeItem("imbatranim:terminal:screen-reader");
    window.dispatchEvent(new StorageEvent("storage", { key: "imbatranim:terminal:screen-reader" }));
    expect(heard).toEqual(["first true", "second true", "second false"]);

    stopSecond();
    await flip();
    window.dispatchEvent(new StorageEvent("storage", { key: "imbatranim:terminal:screen-reader" }));
    expect(heard).toHaveLength(3);
  });
});

describe("the Terminal's two switches in Start", () => {
  it("share one source, as the desktop takes one for a group, and each row turns its own switch", async () => {
    const sources = manifest.commandSources ?? [];
    expect(sources.map((s) => s.group)).toEqual(["Terminal"]);
    const rows = () => sources[0].search("terminal", { http: undefined as never });
    const labels = async () => (await rows()).map((r) => r.label);
    expect(await labels()).toEqual([
      "Notify when a long command finishes: on",
      "Screen reader support in the Terminal: off",
    ]);

    sources[0].activate((await rows())[1]);
    expect([loadNotifyLong(), loadScreenReader()]).toEqual([true, true]);
    sources[0].activate((await rows())[0]);
    expect([loadNotifyLong(), loadScreenReader()]).toEqual([false, true]);
  });
});
