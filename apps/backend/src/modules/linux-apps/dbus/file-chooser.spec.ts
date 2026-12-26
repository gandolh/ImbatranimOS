import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FilesService } from "../../files/files.service";
import { FILE_CHOOSER, FileChooserServer, type FileAsk } from "./file-chooser";
import type { FileFilter } from "./file-types";
import { SETTINGS } from "./settings";
import { MessageType, Variant, type Message } from "./wire";

const REQUESTS = "/org/freedesktop/portal/desktop/request";
const IMAGES: FileFilter = ["Images", [[0, "*.png"]]];
const TEXTS: FileFilter = ["Text", [[0, "*.txt"]]];

describe("the file dialogs Linux apps ask for", () => {
  let dir: string;
  let home: string;
  let server: FileChooserServer;
  /** What the tab shows: the request's number and what it was asked for. */
  let shown: Map<number, FileAsk>;
  let tabThere: boolean;
  /** What the apps heard: who, on which request, the code and the results. */
  let heard: { to?: string; at: string; code: number; results: Record<string, unknown> }[];
  const kept = { FILES_ROOT: process.env.FILES_ROOT, NOTES_DIR: process.env.NOTES_DIR };

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    dir = realpathSync(mkdtempSync(join(tmpdir(), "imb-chooser-")));
    home = join(dir, "home");
    mkdirSync(join(home, "Pictures"), { recursive: true });
    process.env.FILES_ROOT = home;
    shown = new Map();
    tabThere = true;
    heard = [];
    server = new FileChooserServer(
      (m) => {
        expect(`${m.interface}.${m.member} ${m.signature}`).toBe("org.freedesktop.portal.Request.Response ua{sv}");
        const [code, results] = m.body as [number, [string, Variant][]];
        heard.push({
          to: m.destination,
          at: m.path,
          code,
          results: Object.fromEntries(results.map(([k, v]) => [k, v.value])),
        });
      },
      {
        show: (id, ask) => {
          if (tabThere) shown.set(id, ask);
          return tabThere;
        },
        takeAway: (id) => void shown.delete(id),
      },
      new FilesService(),
      (filter) => Promise.resolve(filter[1].map(([, glob]) => glob.slice(2))),
    );
  });
  afterEach(() => {
    server.dispose();
    jest.useRealTimers();
    for (const [name, value] of Object.entries(kept)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(dir, { recursive: true, force: true });
  });

  /** Wait for the disk, as often as it takes and by no clock. */
  const until = async (done: () => boolean) => {
    for (let i = 0; i < 100_000 && !done(); i++) await new Promise((r) => setImmediate(r));
    expect(done()).toBe(true);
  };
  const message = (sender: string, path: string, iface: string, member: string): Message => ({
    type: MessageType.MethodCall,
    flags: 0,
    serial: 1,
    sender,
    path,
    interface: iface,
    member,
    body: [],
  });
  const bytes = (path: string) => new Variant("ay", [...Buffer.from(`${path}\0`)]);

  /** An app's call: the handle it gets, once the dialog had the time to show. */
  async function ask(
    sender: string,
    options: Record<string, Variant> = {},
    method: "OpenFile" | "SaveFile" = "OpenFile",
    title = "Choose",
  ): Promise<string> {
    const answer = server.handle({
      ...message(sender, SETTINGS.path, FILE_CHOOSER, method),
      signature: "ssa{sv}",
      body: ["", title, Object.entries(options)],
    });
    const before = [heard.length, shown.size];
    if (!answer || "error" in answer) throw new Error("refused");
    expect(answer.signature).toBe("o");
    // Nothing may be said of a request before the app has its name.
    expect([heard.length, shown.size]).toEqual(before);
    await until(() => heard.length + shown.size > before[0] + before[1]);
    return answer.body![0] as string;
  }
  const only = () => [...shown][0];
  /** The user's answer, with which the dialog goes. */
  const pick = async (...paths: string[]) => {
    const [id] = only();
    shown.delete(id);
    await server.answeredByUser(
      id,
      paths.map((path) => ({ root: "home", path })),
    );
  };

  it("names a request by the app and its token, and shows the dialog the app described", async () => {
    const handle = await ask(
      ":1.42",
      {
        handle_token: new Variant("s", "gtk7"),
        multiple: new Variant("b", true),
        filters: new Variant("a(sa(us))", [IMAGES, TEXTS]),
        current_folder: bytes(join(home, "Pictures")),
      },
      "OpenFile",
      "File Upload",
    );
    expect(handle).toBe(`${REQUESTS}/1_42/gtk7`);
    expect(only()[1]).toEqual({
      mode: "open",
      title: "File Upload",
      multiple: true,
      extensions: ["png"],
      suggestedName: undefined,
      startIn: { root: "home", path: "Pictures" },
    });
    expect(heard).toEqual([]);
  });

  it("gives the app every chosen file, once, and tells nobody else", async () => {
    const handle = await ask(":1.1", { multiple: new Variant("b", true), filters: new Variant("a(sa(us))", [IMAGES]) });
    const [id] = only();
    await pick("Pictures/a.png", "Pictures/b.png");
    await server.answeredByUser(id, [{ root: "home", path: "Pictures/c.png" }]);
    server.tabLeft();
    jest.advanceTimersByTime(3_600_000);
    expect(heard).toEqual([
      {
        to: ":1.1",
        at: handle,
        code: 0,
        results: {
          uris: [`file://${home}/Pictures/a.png`, `file://${home}/Pictures/b.png`],
          current_filter: IMAGES,
        },
      },
    ]);
  });

  it("escapes a file's name in its address", async () => {
    await ask(":1.1");
    await pick("Pictures/hill #2 90% ș.png");
    expect(heard[0].results.uris).toEqual([`file://${home}/Pictures/hill%20%232%2090%25%20%C8%99.png`]);
  });

  it("gives one file to an app that asked for one", async () => {
    await ask(":1.1");
    expect(only()[1].multiple).toBe(false);
    await pick("a.png", "b.png");
    expect(heard[0].results.uris).toEqual([`file://${home}/a.png`]);
  });

  it("says cancelled, with an empty list of files, when the dialog is closed", async () => {
    const handle = await ask(":1.1", { filters: new Variant("a(sa(us))", [IMAGES]) });
    await pick();
    expect(heard).toEqual([{ to: ":1.1", at: handle, code: 1, results: { uris: [] } }]);
  });

  it("says cancelled after ten minutes without an answer, and takes the dialog away", async () => {
    await ask(":1.1");
    jest.advanceTimersByTime(599_999);
    expect([heard.length, shown.size]).toEqual([0, 1]);
    jest.advanceTimersByTime(1);
    expect([heard.map((h) => h.code), shown.size]).toEqual([[1], 0]);
  });

  it("refuses an app's second request while its first is open, and takes one after it", async () => {
    const first = await ask(":1.1", { handle_token: new Variant("s", "a") });
    const second = await ask(":1.1", { handle_token: new Variant("s", "a") });
    expect(second).not.toBe(first);
    expect(heard).toEqual([{ to: ":1.1", at: second, code: 1, results: { uris: [] } }]);
    expect(shown.size).toBe(1);
    await pick("a.png");
    await ask(":1.1");
    expect(heard.map((h) => h.code)).toEqual([1, 0]);
    expect(shown.size).toBe(1);
  });

  it("takes five requests at once, and refuses a sixth app's", async () => {
    for (let app = 1; app <= 5; app++) await ask(`:1.${app}`);
    expect([shown.size, heard.length]).toEqual([5, 0]);
    await ask(":1.6");
    expect([shown.size, heard.map((h) => `${h.to} ${h.code}`)]).toEqual([5, [":1.6 1"]]);
  });

  it("takes the dialog away and says nothing when the app closes its request, and leaves another app's alone", async () => {
    const handle = await ask(":1.1");
    const close = (sender: string) => server.handle(message(sender, handle, "org.freedesktop.portal.Request", "Close"));
    expect(close(":1.2")).toBeUndefined();
    expect(shown.size).toBe(1);
    expect(close(":1.1")).toEqual({});
    jest.advanceTimersByTime(3_600_000);
    expect([shown.size, heard.length]).toEqual([0, 0]);
  });

  it("takes the dialog of an app that is gone away, and no other's", async () => {
    await ask(":1.1");
    await ask(":1.2", {}, "OpenFile", "Still here");
    server.appLeft(":1.1");
    expect([...shown.values()].map((a) => a.title)).toEqual(["Still here"]);
    expect(heard).toEqual([]);
  });

  it("says cancelled to every app when the tab goes, and to one that asks without a tab", async () => {
    await ask(":1.1");
    await ask(":1.2");
    tabThere = false;
    server.tabLeft();
    await ask(":1.3");
    expect(heard.map((h) => `${h.to} ${h.code}`)).toEqual([":1.1 1", ":1.2 1", ":1.3 1"]);
  });

  it.each(["../outside.txt", "out/outside.txt", "out"])("gives no address outside the home: %s", async (path) => {
    writeFileSync(join(dir, "outside.txt"), "");
    symlinkSync(dir, join(home, "out"));
    await ask(":1.1");
    await pick(path);
    expect(heard.map((h) => [h.code, h.results.uris])).toEqual([[1, []]]);
  });

  it.each([
    ["in the home", "home/notes", 0, (at: string) => [`file://${at}/home/notes/todo.md`]],
    ["elsewhere, and none there", "notes", 1, () => []],
  ])("gives a note's address where the notes are %s", async (_, notes, code, uris) => {
    process.env.NOTES_DIR = join(dir, notes);
    mkdirSync(join(dir, notes));
    await ask(":1.1");
    await server.answeredByUser(only()[0], [{ root: "notes", path: "todo.md" }]);
    expect(heard.map((h) => [h.code, h.results.uris])).toEqual([[code, uris(dir)]]);
  });

  it("asks where to save under the app's name for it, and makes the folder that is typed with a new name", async () => {
    await ask(
      ":1.1",
      { current_name: new Variant("s", "page.html"), current_folder: bytes(join(home, "Pictures")) },
      "SaveFile",
      "",
    );
    expect(only()[1]).toMatchObject({
      mode: "save",
      title: "Save as",
      suggestedName: "page.html",
      startIn: { root: "home", path: "Pictures" },
    });
    await pick("Pictures/Trip/new.html");
    expect(heard[0].results.uris).toEqual([`file://${home}/Pictures/Trip/new.html`]);
    expect(existsSync(join(home, "Pictures/Trip"))).toBe(true);
    expect(existsSync(join(home, "Pictures/Trip/new.html"))).toBe(false);
  });

  it("opens where the file is that the app saves again", async () => {
    await ask(":1.1", { current_file: bytes(join(home, "Pictures/old.txt")) }, "SaveFile");
    expect(only()[1]).toMatchObject({ suggestedName: "old.txt", startIn: { root: "home", path: "Pictures" } });
  });

  it("chooses one folder for an app that asks for folders", async () => {
    await ask(":1.1", { directory: new Variant("b", true), multiple: new Variant("b", true) });
    expect(only()[1]).toMatchObject({ mode: "directory", multiple: false });
    await pick("Pictures");
    expect(heard[0].results.uris).toEqual([`file://${home}/Pictures`]);
  });

  it("shows the file type the app has chosen, before the first of its list", async () => {
    await ask(":1.1", {
      filters: new Variant("a(sa(us))", [IMAGES, TEXTS]),
      current_filter: new Variant("(sa(us))", TEXTS),
    });
    expect(only()[1].extensions).toEqual(["txt"]);
  });

  it("answers the version GTK asks for, and leaves the settings to their own server", () => {
    const get = (iface: string) => ({
      ...message(":1.1", SETTINGS.path, "org.freedesktop.DBus.Properties", "Get"),
      signature: "ss",
      body: [iface, "version"],
    });
    expect(server.handle(get(FILE_CHOOSER))).toEqual({ signature: "v", body: [new Variant("u", 4)] });
    expect(server.handle(get(SETTINGS.interface))).toBeUndefined();
    expect(server.handle(message(":1.1", SETTINGS.path, FILE_CHOOSER, "SaveFiles"))).toBeUndefined();
  });
});
