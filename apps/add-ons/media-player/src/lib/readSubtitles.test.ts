import type { SystemHandle } from "@imbatranim/ui";
import { describe, expect, it, vi } from "vitest";
import { readSubtitles } from "./readSubtitles";
import { parseSubtitles } from "./subtitles";

const cue = (text: string) => `1\n00:00:01,000 --> 00:00:02,500\n${text}\n`;
const lossy = cue("\uFFFDedin\uFFFD\uFFFD");
// The same cue with "Şedinţă" in windows-1250.
const old = Uint8Array.from(cue("\xAAedin\xFE\xE3"), (letter) => letter.charCodeAt(0)).buffer;

function files(answered: { content: string; utf8?: boolean }, read: SystemHandle["fs"]["read"]) {
  const get = vi.fn(async () => ({ data: answered, status: 200, headers: {} }));
  return { get, system: { http: { get }, fs: { read } } as unknown as SystemHandle };
}

describe("the subtitles of a video", () => {
  it("have the letters of an old file", async () => {
    const read = vi.fn(async () => old);
    const { system } = files({ content: lossy, utf8: false }, read);
    expect(parseSubtitles(await readSubtitles(system, "home", "films/a.srt"))).toEqual([
      expect.objectContaining({ start: 1, end: 2.5, text: "Şedinţă" }),
    ]);
    expect(read).toHaveBeenCalledExactlyOnceWith("home", "films/a.srt");
  });

  it("are read once from a UTF-8 file", async () => {
    const read = vi.fn(async () => old);
    const { system, get } = files({ content: cue("Ședință"), utf8: true }, read);
    expect(await readSubtitles(system, "home", "a.srt")).toBe(cue("Ședință"));
    expect(get).toHaveBeenCalledExactlyOnceWith("/files/content", { params: { root: "home", path: "a.srt" } });
    expect(read).not.toHaveBeenCalled();
  });

  it("are the server's text when the bytes can't be read", async () => {
    const { system } = files({ content: lossy, utf8: false }, async () => Promise.reject(new Error("gone")));
    expect(await readSubtitles(system, "home", "a.srt")).toBe(lossy);
  });
});
