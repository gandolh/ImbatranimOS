import { describe, expect, it } from "vitest";
import { icsToEvents } from "./ics";
import { icsText } from "./icsText";

const BOM = [0xef, 0xbb, 0xbf];
// "Şedinţă" as windows-1250 writes it.
const OLD_TITLE = [0xaa, 0x65, 0x64, 0x69, 0x6e, 0xfe, 0xe3];

const utf8 = (text: string) => [...new TextEncoder().encode(text)];

function ics(title: number[], before: number[] = []): ArrayBuffer {
  const head = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20260706T090000\r\nDTEND:20260706T093000\r\nSUMMARY:";
  return Uint8Array.from([...before, ...utf8(head), ...title, ...utf8("\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n")]).buffer;
}

const titles = (bytes: ArrayBuffer) => icsToEvents(icsText(bytes)).events.map((event) => event.title);

describe("the text of a calendar file", () => {
  it("has the letters of an old file", () => {
    expect(titles(ics(OLD_TITLE))).toEqual(["Şedinţă"]);
  });

  it("has the letters of an old file whose line goes on in the next one", () => {
    expect(titles(ics([...OLD_TITLE, ...utf8("\r\n "), ...OLD_TITLE]))).toEqual(["ŞedinţăŞedinţă"]);
  });

  it.each([
    ["with a byte order mark", BOM],
    ["without one", []],
  ])("is a UTF-8 file's own, %s", (_what, before) => {
    const bytes = ics(utf8("Ședință"), before);
    expect(icsText(bytes).split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
    expect(titles(bytes)).toEqual(["Ședință"]);
  });

  it.each([
    ["Windows", "\r\n "],
    ["Unix", "\n\t"],
  ])("is UTF-8 also when a long line is cut in the middle of a letter, with the line breaks of %s", (_what, cut) => {
    const [first, second] = utf8("ș");
    expect(titles(ics([...utf8("Ma"), first, ...utf8(cut), second, ...utf8("ina și țara")], BOM))).toEqual([
      "Mașina și țara",
    ]);
  });
});
