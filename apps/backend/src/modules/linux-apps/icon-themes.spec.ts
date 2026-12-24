import {
  mkdirSync,
  mkdtempSync,
  promises as fs,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { required } from "../../lib/required";
import { IconThemes } from "./icon-themes";

const INDEX_MAX = 512 * 1024;

describe("IconThemes", () => {
  let root: string;
  let store: string;
  let home: string;
  /** The first theme package's `share/icons`, which the profile shows. */
  let packaged: string;
  /** The user's own themes. */
  let own: string;
  let outside: string;
  let themes: IconThemes;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "icon-themes-")));
    store = join(root, "store");
    home = join(root, "home");
    outside = join(root, "outside");
    packaged = join(store, "aaa-themes", "share", "icons");
    own = join(home, ".local", "share", "icons");
    for (const dir of [packaged, own, outside]) mkdirSync(dir, { recursive: true });
    symlinkSync(join(store, "aaa-themes"), join(root, "profile"));
    themes = new IconThemes(() => ({ profile: join(root, "profile"), store, home }));
  });
  afterEach(() => {
    jest.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  function write(path: string, text: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }

  /** A theme in `base`: `folders` maps a subfolder to its section's lines, `icons` are files under the theme. */
  function theme(
    base: string,
    id: string,
    folders: Record<string, string>,
    icons: string[],
    keys = `Name=${id}`,
  ): void {
    const sections = Object.entries(folders).map(([dir, lines]) => `[${dir}]\n${lines}\n`);
    write(
      join(base, id, "index.theme"),
      `[Icon Theme]\n${keys}\nDirectories=${Object.keys(folders).join(",")}\n\n${sections.join("\n")}`,
    );
    for (const icon of icons) write(join(base, id, icon), `${id}/${icon}`);
  }

  const fixed = (size: number, more = "") => `Size=${size}\nType=Fixed\n${more}`;

  /** What the found icon's file says, which is its theme and place; null when none is found. */
  async function find(id: string, ...names: string[]): Promise<string | null> {
    const path = await themes.find(id, names);
    return path && readFileSync(path, "utf8");
  }

  describe("picks a size", () => {
    const everySize = (id: string, folders: Record<string, string>) =>
      theme(
        packaged,
        id,
        folders,
        Object.keys(folders).map((dir) => `${dir}/app.png`),
      );

    it("takes the exact one, wherever the theme lists it", async () => {
      everySize("T", {
        "256x256": fixed(256),
        "64x64@2": fixed(64, "Scale=2"),
        "128x128": fixed(128),
        "96x96": fixed(96),
      });
      expect(await find("T", "app")).toBe("T/128x128/app.png");
    });

    it("takes the closest one when no size is exact", async () => {
      everySize("T", { "16x16": fixed(16), "256x256": fixed(256), "96x96": fixed(96), "48x48": fixed(48) });
      expect(await find("T", "app")).toBe("T/96x96/app.png");
    });

    it("counts a folder's scale", async () => {
      everySize("T", { "96x96": fixed(96), "64x64@2": fixed(64, "Scale=2") });
      expect(await find("T", "app")).toBe("T/64x64@2/app.png");
    });

    it("takes a scalable folder whose range holds the size", async () => {
      everySize("T", {
        "120x120": fixed(120),
        small: "Size=64\nType=Scalable\nMinSize=16\nMaxSize=96",
        big: "Size=64\nType=Scalable\nMinSize=16\nMaxSize=512",
      });
      expect(await find("T", "app")).toBe("T/big/app.png");
    });

    it("measures a threshold folder from its size give or take the threshold", async () => {
      // 100 ± 20 ends 8 below 128; 116 is 12 below. Measured from MaxSize, as the pseudocode has it, 100 is 28 below.
      everySize("T", { "116x116": fixed(116), "100x100": "Size=100\nThreshold=20" });
      expect(await find("T", "app")).toBe("T/100x100/app.png");
    });

    it("keeps to the theme's own icon when its parent has a better size", async () => {
      theme(packaged, "Base", { "128": fixed(128) }, ["128/app.png"]);
      theme(packaged, "T", { "16": fixed(16) }, ["16/app.png"], "Inherits=Base");
      expect(await find("T", "app")).toBe("T/16/app.png");
    });
  });

  describe("follows parents", () => {
    const one = { "128": fixed(128) };

    it("finds a name only a parent has, past a parent that isn't installed", async () => {
      theme(packaged, "Base", one, ["128/app.svg"]);
      theme(packaged, "T", one, [], "Inherits=hicolor,breeze,Base");
      expect(await find("T", "app")).toBe("Base/128/app.svg");
      expect(await find("T", "nothing")).toBeNull();
      expect(await find("breeze", "app")).toBeNull();
    });

    it("ends when two themes name each other", async () => {
      theme(packaged, "A", one, [], "Inherits=B");
      theme(packaged, "B", one, ["128/app.svg"], "Inherits=A");
      expect(await find("A", "app")).toBe("B/128/app.svg");
      expect(await find("A", "nothing")).toBeNull();
    });

    it("goes eight levels up, and no further", async () => {
      for (let i = 0; i <= 9; i++) theme(packaged, `T${i}`, one, [`128/only-${i}.svg`], `Inherits=T${i + 1}`);
      expect(await find("T0", "only-8")).toBe("T8/128/only-8.svg");
      expect(await find("T0", "only-9")).toBeNull();
    });

    it("tries every name in a theme before its parent, in the order asked", async () => {
      theme(packaged, "Base", one, ["128/exact.svg"]);
      theme(packaged, "T", one, ["128/alias.svg", "128/other.svg"], "Inherits=Base");
      expect(await find("T", "exact", "alias", "other")).toBe("T/128/alias.svg");
    });

    it("never reads hicolor, where every app puts its own icon", async () => {
      theme(packaged, "hicolor", one, ["128/app.svg"]);
      theme(packaged, "T", one, [], "Inherits=hicolor");
      expect(await find("T", "app")).toBeNull();
      expect(await find("hicolor", "app")).toBeNull();
    });
  });

  describe("for a file type", () => {
    /** Two drawings of each file type, and an app's icon that has a file type's name, listed first as real themes do. */
    const mixed = (id: string, icons: string[], keys?: string) =>
      theme(
        packaged,
        id,
        {
          "scalable/apps": "Size=64\nType=Scalable\nMinSize=16\nMaxSize=512\nContext=Applications",
          "16/mimetypes": fixed(16, "Context=MimeTypes"),
          "16/places": fixed(16, "Context=Places"),
          "scalable/mimetypes": "Size=64\nType=Scalable\nMinSize=24\nMaxSize=512\nContext=MimeTypes",
        },
        icons,
        keys,
      );
    async function findFile(id: string, size: 16 | 24 | 32 | 48 | 128, ...names: string[]): Promise<string | null> {
      const path = await themes.find(id, names, size, "file");
      return path && readFileSync(path, "utf8");
    }

    it("answers an app's icon and the size of 128 when neither size nor kind is given", async () => {
      mixed("T", ["scalable/apps/application-pdf.svg", "16/mimetypes/application-pdf.svg", "16/places/folder.svg"]);
      expect(await find("T", "application-pdf")).toBe("T/scalable/apps/application-pdf.svg");
      expect(await find("T", "folder")).toBe("T/16/places/folder.svg");
      theme(packaged, "Sizes", { "16": fixed(16), "128": fixed(128) }, ["16/app.svg", "128/app.svg"]);
      expect(await find("Sizes", "app")).toBe("Sizes/128/app.svg");
    });

    it("takes the drawing made for the size asked", async () => {
      mixed("T", ["16/mimetypes/text-plain.svg", "scalable/mimetypes/text-plain.svg"]);
      expect(await findFile("T", 16, "text-plain")).toBe("T/16/mimetypes/text-plain.svg");
      for (const size of [24, 32, 48, 128] as const)
        expect(await findFile("T", size, "text-plain")).toBe("T/scalable/mimetypes/text-plain.svg");
      expect(await findFile("T", 16, "text-plain")).toBe("T/16/mimetypes/text-plain.svg");
    });

    it("tries every name among file types and places before an app's folder", async () => {
      mixed("T", ["scalable/apps/application-pdf.svg", "16/mimetypes/x-office-document.svg", "16/places/folder.svg"]);
      expect(await findFile("T", 48, "application-pdf", "x-office-document")).toBe(
        "T/16/mimetypes/x-office-document.svg",
      );
      expect(await findFile("T", 48, "application-pdf", "folder")).toBe("T/16/places/folder.svg");
      expect(await findFile("T", 48, "application-pdf")).toBe("T/scalable/apps/application-pdf.svg");
    });

    it("keeps an app's answer and a file's apart, whichever was asked first", async () => {
      mixed("T", ["scalable/apps/application-pdf.svg", "scalable/mimetypes/application-pdf.svg"]);
      const app = "T/scalable/apps/application-pdf.svg";
      const file = "T/scalable/mimetypes/application-pdf.svg";
      expect(await find("T", "application-pdf")).toBe(app);
      expect(await findFile("T", 128, "application-pdf")).toBe(file);
      expect(await find("T", "application-pdf")).toBe(app);
    });

    it("answers from the theme's app folder before its parent", async () => {
      mixed("Base", ["scalable/mimetypes/application-pdf.svg"]);
      mixed("T", ["scalable/apps/application-pdf.svg"], "Inherits=Base");
      expect(await findFile("T", 48, "application-pdf")).toBe("T/scalable/apps/application-pdf.svg");
    });
  });

  describe("reads a theme it can't trust", () => {
    const one = { "128": fixed(128) };

    it("follows a link inside the store and the user's folder, and none that leaves them", async () => {
      write(join(store, "bbb-art", "art.svg"), "art");
      write(join(outside, "secret.svg"), "secret");
      theme(packaged, "T", one, []);
      mkdirSync(join(packaged, "T", "128"));
      symlinkSync(join(store, "bbb-art", "art.svg"), join(packaged, "T", "128", "good.svg"));
      symlinkSync(join(outside, "secret.svg"), join(packaged, "T", "128", "bad.svg"));
      expect(await find("T", "good")).toBe("art");
      expect(await find("T", "bad")).toBeNull();
      expect(await themes.open(join(packaged, "T", "128", "bad.svg"))).toBeNull();
    });

    it("skips a theme, an index and a whole icon folder that are links to elsewhere", async () => {
      theme(outside, "Elsewhere", one, ["128/app.svg"]);
      symlinkSync(join(outside, "Elsewhere"), join(own, "Linked"));
      mkdirSync(join(own, "Index", "128"), { recursive: true });
      write(join(own, "Index", "128", "app.svg"), "x");
      symlinkSync(join(outside, "Elsewhere", "index.theme"), join(own, "Index", "index.theme"));
      expect(await find("Linked", "app")).toBeNull();
      expect(await find("Index", "app")).toBeNull();

      rmSync(own, { recursive: true });
      symlinkSync(outside, own);
      expect(await find("Elsewhere", "app")).toBeNull();
      expect(await themes.list()).toEqual([]);
    });

    it("reads nothing outside when a folder becomes a link between the check and the opening", async () => {
      theme(own, "T", one, ["128/app.svg"]);
      write(join(outside, "app.svg"), "secret");
      const path = required(await themes.find("T", ["app"]), "the icon");
      const good = required(await themes.open(path), "the open icon");
      expect(await good.readFile("utf8")).toBe("T/128/app.svg");
      await good.close();

      jest.spyOn(fs, "realpath").mockImplementation((asked) => {
        const real = realpathSync(asked as string);
        if (asked === path) {
          rmSync(join(own, "T", "128"), { recursive: true });
          symlinkSync(outside, join(own, "T", "128"));
        }
        return Promise.resolve(real);
      });
      expect(await themes.open(path)).toBeNull();
      expect(readFileSync(path, "utf8")).toBe("secret");
    });

    it("refuses names that are paths", async () => {
      theme(packaged, "T", one, ["secret.svg", "128/sub/app.svg", "128/app.svg"], "Inherits=../loose");
      theme(join(packaged, ".."), "loose", one, ["128/parent.svg"]);
      expect(await find("T", "../secret")).toBeNull();
      expect(await find("T", "sub/app")).toBeNull();
      expect(await find("T", "..", ".", "", "a\0b")).toBeNull();
      expect(await find("T", "parent")).toBeNull();
      expect(await find("../loose", "parent")).toBeNull();
      expect(await themes.find(["T"], ["app"])).toBeNull();
    });

    it("doesn't leave the theme through its folder list", async () => {
      theme(packaged, "Other", one, ["128/app.svg"]);
      theme(packaged, "T", { "../Other/128": fixed(128) }, []);
      expect(await find("T", "app")).toBeNull();
    });

    it("serves only a picture, whatever the link to it is called", async () => {
      write(join(store, "bbb-notes", "notes.txt"), "notes");
      theme(packaged, "T", one, []);
      mkdirSync(join(packaged, "T", "128"));
      symlinkSync(join(store, "bbb-notes", "notes.txt"), join(packaged, "T", "128", "app.svg"));
      expect(await find("T", "app")).toBeNull();
    });

    it("ignores an index.theme over 512 KB", async () => {
      for (const [id, size] of [
        ["Full", INDEX_MAX],
        ["Over", INDEX_MAX + 1],
      ] as const) {
        theme(packaged, id, one, ["128/app.svg"]);
        const index = join(packaged, id, "index.theme");
        const text = readFileSync(index, "utf8") + "\n#";
        writeFileSync(index, text + "x".repeat(size - text.length));
      }
      expect(await find("Full", "app")).toBe("Full/128/app.svg");
      expect(await find("Over", "app")).toBeNull();
      expect((await themes.list()).map((t) => t.id)).toEqual(["Full"]);
    });
  });

  describe("remembers its answers", () => {
    const one = { "128": fixed(128) };

    it("answers from the new package when the profile moves to one", async () => {
      theme(packaged, "T", one, ["128/app.svg"]);
      expect(await find("T", "app")).toBe("T/128/app.svg");
      const next = join(store, "bbb-themes", "share", "icons");
      theme(next, "T", one, []);
      write(join(next, "T", "128", "app.svg"), "new");
      rmSync(join(root, "profile"));
      symlinkSync(join(store, "bbb-themes"), join(root, "profile"));
      expect(await find("T", "app")).toBe("new");
    });

    it("looks at the user's own folder again after five seconds, and not at the store", async () => {
      const now = jest.spyOn(performance, "now").mockReturnValue(1000);
      theme(own, "Mine", one, []);
      theme(packaged, "Packaged", one, []);
      expect(await find("Mine", "app")).toBeNull();
      expect(await find("Packaged", "app")).toBeNull();
      write(join(own, "Mine", "128", "app.svg"), "added");
      write(join(packaged, "Packaged", "128", "app.svg"), "added");
      now.mockReturnValue(5999);
      expect(await find("Mine", "app")).toBeNull();
      now.mockReturnValue(6000);
      expect(await find("Mine", "app")).toBe("added");
      expect(await find("Packaged", "app")).toBeNull();
    });
  });

  it("lists the installed themes by folder and name, without hidden ones, hicolor and cursors", async () => {
    const one = { "128": fixed(128) };
    theme(packaged, "Flat-dark", one, [], "Name=Flat dark");
    theme(packaged, "hicolor", one, []);
    theme(packaged, "Secret", one, [], "Name=Secret\nHidden=true");
    theme(own, "Mine", one, [], "Comment=No name");
    write(join(own, "Cursors", "index.theme"), "[Icon Theme]\nName=Cursors\n");
    write(join(own, "notes.txt"), "not a theme");
    expect(await themes.list()).toEqual([
      { id: "Flat-dark", name: "Flat dark" },
      { id: "Mine", name: "Mine" },
    ]);
  });

  it("prefers the user's copy of a theme, and finds in the packaged one what that copy lacks", async () => {
    const one = { "128": fixed(128) };
    theme(packaged, "T", one, ["128/both.svg", "128/packaged.svg"], "Name=Packaged");
    theme(own, "T", one, [], "Name=Mine");
    write(join(own, "T", "128", "both.svg"), "mine");
    expect(await find("T", "both")).toBe("mine");
    expect(await find("T", "packaged")).toBe("T/128/packaged.svg");
    expect(await themes.list()).toEqual([{ id: "T", name: "Mine" }]);
  });
});
