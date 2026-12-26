import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extensionsOf, type FileFilter } from "./file-types";

describe("the extensions an app's file type stands for", () => {
  let mime: string;
  beforeAll(() => {
    mime = mkdtempSync(join(tmpdir(), "imb-mime-"));
    writeFileSync(
      join(mime, "globs2"),
      [
        "50:image/png:*.png",
        "50:image/jpeg:*.jpg",
        "50:image/jpeg:*.jpeg",
        "50:text/plain:*.txt",
        "50:text/markdown:*.md",
        "50:application/json:*.json",
        "50:application/javascript:*.js",
        "50:application/zip:*.zip",
        "50:text/x-makefile:makefile",
      ].join("\n"),
    );
    writeFileSync(
      join(mime, "subclasses"),
      "application/json application/javascript\napplication/javascript text/plain\n",
    );
  });
  afterAll(() => rmSync(mime, { recursive: true, force: true }));

  const of = (...rules: FileFilter[1]) => extensionsOf(["Files", rules], join(mime, "no-profile"), mime);

  it("come from its patterns, in either case, and by the last extension alone", async () => {
    expect(await of([0, "*.png"], [0, "*.[jJ][pP][gG]"], [0, "*.TIFF"], [0, "*.tar.gz"])).toEqual([
      "png",
      "jpg",
      "tiff",
      "gz",
    ]);
  });

  it("come from the MIME database for a type and for a family of types", async () => {
    expect(await of([1, "image/jpeg"])).toEqual(["jpg", "jpeg"]);
    expect(await of([1, "image/*"], [0, "*.xcf"])).toEqual(["xcf", "png", "jpg", "jpeg"]);
  });

  it("hold every kind of text for plain text, so a text editor shows notes and code", async () => {
    expect(await of([1, "text/plain"])).toEqual(["txt", "md", "json", "js", "makefile"]);
  });

  it.each<[string, FileFilter[1]]>([
    ["every file", [[0, "*"]]],
    ["a file with a dot", [[0, "*.*"]]],
    [
      "a name with another shape",
      [
        [0, "*.png"],
        [0, "README*"],
      ],
    ],
    ["a set of letters", [[0, "*.r[0-9][0-9]"]]],
    [
      "a type the database doesn't know",
      [
        [1, "image/png"],
        [1, "application/x-unheard-of"],
      ],
    ],
    ["no rule at all", []],
  ])("are none for %s, and the dialog then hides nothing", async (_, rules) => {
    expect(await of(...rules)).toBeUndefined();
  });
});
