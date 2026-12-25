import { decodeText, encodeOldText, splitDiff } from "./text-encoding";

const everyByte = Buffer.from(Array.from({ length: 256 }, (_, byte) => byte));

describe("the text of a file's bytes", () => {
  it("has a character of its own for each byte of windows-1250", () => {
    const text = decodeText(everyByte.subarray(1));
    expect(text).toHaveLength(255);
    expect(new Set(text).size).toBe(255);
  });

  it("has the Romanian letters of Windows", () => {
    const bytes = Buffer.from([0xaa, 0xba, 0xde, 0xfe, 0xc3, 0xe3, 0xc2, 0xe2, 0xce, 0xee]);
    expect(decodeText(bytes)).toBe("ŞşŢţĂăÂâÎî");
  });

  it("is UTF-8 where the bytes are UTF-8", () => {
    expect(decodeText(Buffer.from([0xc8, 0x99, 0x0a]))).toBe("ș\n");
  });

  it("has a replacement sign where a file with a NUL byte isn't UTF-8", () => {
    expect(decodeText(everyByte.subarray(0, 129))).toHaveLength(129);
    expect(decodeText(everyByte.subarray(0, 129)).at(-1)).toBe("\uFFFD");
  });
});

describe("the bytes of a text", () => {
  it("are the 256 of windows-1250 again", () => {
    expect(encodeOldText(decodeText(everyByte.subarray(1)))).toEqual(everyByte.subarray(1));
  });

  it("are none for a letter that windows-1250 lacks", () => {
    expect(encodeOldText("Maşina")).toEqual(Buffer.from([0x4d, 0x61, 0xba, 0x69, 0x6e, 0x61]));
    expect(encodeOldText("Mașina")).toBeNull();
  });
});

describe("a diff of several files", () => {
  it("is read file by file, also in the middle of a merge", () => {
    const old = Buffer.from([0xba]);
    const diff = Buffer.concat([
      Buffer.from("diff --git a/a b/a\n+ș\rdiff --git \n* Unmerged path "),
      old,
      Buffer.from("\ndiff --cc b\n++"),
      old,
      Buffer.from("\ndiff --git a/c b/c\n-ț\n"),
    ]);
    expect(splitDiff(diff).map(decodeText)).toEqual([
      "diff --git a/a b/a\n+ș\rdiff --git \n",
      "* Unmerged path ş\n",
      "diff --cc b\n++ş\n",
      "diff --git a/c b/c\n-ț\n",
    ]);
  });
});
