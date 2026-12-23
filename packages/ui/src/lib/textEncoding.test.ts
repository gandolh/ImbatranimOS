import { describe, expect, it } from "vitest";
import { decodeFileText, encodeFileText, toOldLetters } from "./textEncoding";

const all = Uint8Array.from({ length: 255 }, (_, i) => i + 1);

describe("a file that is not UTF-8", () => {
  it("goes through all 255 bytes but NUL and back unchanged", () => {
    const { text, encoding } = decodeFileText(all);
    expect(encoding).toBe("windows-1250");
    const back = encodeFileText(text, "windows-1250");
    expect(back.encoding).toBe("windows-1250");
    expect([...back.bytes]).toEqual([...all]);
  });

  it("reads the Romanian letters of Windows", () => {
    expect(decodeFileText(Uint8Array.from([0xaa, 0xba, 0xde, 0xfe, 0xc3, 0xe3, 0xc2, 0xe2, 0xce, 0xee])).text).toBe(
      "ŞşŢţĂăÂâÎî",
    );
  });

  it("writes ș and ț as the cedilla letters' bytes", () => {
    expect([...encodeFileText("Șșțăîâ Ț", "windows-1250").bytes]).toEqual([
      0xaa, 0xba, 0xfe, 0xe3, 0xee, 0xe2, 0x20, 0xde,
    ]);
    expect(toOldLetters("Mașină, țară")).toBe("Maşină, ţară");
  });

  it("writes UTF-8 for a character it lacks, and names the first", () => {
    const written = encodeFileText("ș €日本", "windows-1250");
    // The euro is in windows-1250 (0x80); the first one it lacks is 日.
    expect(written.missing).toBe("日");
    expect(written.encoding).toBe("utf-8");
    expect([...written.bytes]).toEqual([...new TextEncoder().encode("ș €日本")]);
  });

  it("is not guessed at when it has a NUL", () => {
    expect(decodeFileText(Uint8Array.from([0x89, 0x50, 0x00, 0x0a])).encoding).toBeNull();
    expect(decodeFileText(Uint8Array.from([0xff, 0xfe, 0x61, 0x00])).encoding).toBeNull();
  });
});

describe("a UTF-8 file", () => {
  it("keeps its byte order mark and its ș", () => {
    const bytes = Uint8Array.from([0xef, 0xbb, 0xbf, 0xc8, 0x99]);
    const { text, encoding } = decodeFileText(bytes);
    expect([text, encoding]).toEqual(["\uFEFFș", "utf-8"]);
    expect([...encodeFileText(text, "utf-8").bytes]).toEqual([...bytes]);
  });
});
