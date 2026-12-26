import { basename, dirname, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { makeFolders, type FilesService } from "../../files/files.service";
import type { HandlerResult } from "./connection";
import type { FileFilter } from "./file-types";
import type { SignalSender } from "./notifications";
import { SETTINGS } from "./settings";
import { Variant, type Message } from "./wire";

/**
 * `org.freedesktop.portal.FileChooser` on a session's bus: a Linux app asks
 * for a file, the desktop's own dialog opens in the tab, and the app gets the
 * file's address. It answers on the Settings portal's name and connection.
 *
 * Every request ends in one `Response`: the files, or "cancelled" when the
 * dialog was closed, the tab went, nobody answered for ten minutes, or there
 * were too many requests. Only an app that takes its request back, or is gone,
 * gets none. `SaveFiles` isn't offered.
 *
 * https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.FileChooser.html
 */

export const FILE_CHOOSER = "org.freedesktop.portal.FileChooser";
const REQUEST = "org.freedesktop.portal.Request";
const REQUESTS = `${SETTINGS.path}/request`;

/** The version whose options are read: folders since 3, a folder to open in since 4. GTK 4 asks for 3 at least. */
const VERSION = 4;

/** Requests open at once in a session; an app has one at a time. */
const MAX_OPEN = 5;
/** A request nobody answers ends after this long. */
const NO_ANSWER_MS = 10 * 60_000;
const MAX_TITLE = 200;

const CHOSEN = 0;
const CANCELLED = 1;

/** A file as the desktop names it: a root of Files, and a path in it. */
export type Choice = { root: string; path: string };

/** What the tab's dialog is asked for. */
export type FileAsk = {
  mode: "open" | "save" | "directory";
  title: string;
  multiple: boolean;
  /** Lowercase and without the dot; without any, every file shows. */
  extensions?: string[];
  suggestedName?: string;
  startIn?: Choice;
};

type FileChooserTab = {
  /** Show a request's dialog; false when no tab is there. */
  show(id: number, ask: FileAsk): boolean;
  takeAway(id: number): void;
};

type Request = {
  id: number;
  /** The app's name on the bus. */
  sender: string;
  /** The request's object, where the app hears its `Response`. */
  handle: string;
  multiple: boolean;
  save: boolean;
  /** The file type the dialog shows, which the app hears back. */
  filter: FileFilter | undefined;
  timer: NodeJS.Timeout;
};

type Options = Map<string, Variant>;

/** An option of the type the portal's document gives it; one of another type counts as missing. */
function option<T>(options: Options, name: string, signature: string): T | undefined {
  const v = options.get(name);
  return v?.signature === signature ? (v.value as T) : undefined;
}

/** A path option: its bytes, closed by a zero. */
function pathOption(options: Options, name: string): string | undefined {
  const bytes = option<number[]>(options, name, "ay");
  return bytes && Buffer.from(bytes).toString("utf8").replace(/\0.*$/s, "");
}

const TITLES = { open: "Open a file", save: "Save as", directory: "Choose a folder" } as const;

export class FileChooserServer {
  private nextId = 1;
  private readonly open = new Map<number, Request>();

  constructor(
    private readonly signal: SignalSender,
    private readonly tab: FileChooserTab,
    /** The Files routes' own check of a path. */
    private readonly files: Pick<FilesService, "resolveSafe">,
    /** The extensions of a file type, or undefined to show every file. */
    private readonly extensionsOf: (filter: FileFilter) => Promise<string[] | undefined>,
  ) {}

  /** Answer a method call on the bus, or undefined for one this isn't. */
  handle(call: Message): HandlerResult | undefined {
    if (call.path?.startsWith(`${REQUESTS}/`)) return this.closeByCall(call);
    if (call.path !== SETTINGS.path) return undefined;
    switch (`${call.interface ?? FILE_CHOOSER}.${call.member}`) {
      case `${FILE_CHOOSER}.OpenFile`:
        return this.ask(call, false);
      case `${FILE_CHOOSER}.SaveFile`:
        return this.ask(call, true);
      case "org.freedesktop.DBus.Properties.Get":
        if (call.body[0] !== FILE_CHOOSER || call.body[1] !== "version") return undefined;
        return { signature: "v", body: [new Variant("u", VERSION)] };
      case "org.freedesktop.DBus.Properties.GetAll":
        if (call.body[0] !== FILE_CHOOSER) return undefined;
        return { signature: "a{sv}", body: [[["version", new Variant("u", VERSION)]]] };
      default:
        return undefined;
    }
  }

  private ask(call: Message, save: boolean): HandlerResult {
    if (call.signature !== "ssa{sv}") {
      return {
        error: "org.freedesktop.DBus.Error.InvalidArgs",
        message: `${call.member} takes (ssa{sv})`,
      };
    }
    const title = call.body[1] as string;
    const options: Options = new Map(call.body[2] as [string, Variant][]);
    const id = this.nextId++;
    const request: Request = {
      id,
      sender: call.sender ?? "",
      handle: this.handleFor(call.sender ?? "", option(options, "handle_token", "s"), id),
      multiple: option(options, "multiple", "b") ?? false,
      save,
      filter:
        option(options, "current_filter", "(sa(us))") ?? option<FileFilter[]>(options, "filters", "a(sa(us))")?.[0],
      timer: setTimeout(() => this.cancel(request), NO_ANSWER_MS),
    };
    request.timer.unref();
    const open = [...this.open.values()];
    const tooMany = open.length >= MAX_OPEN || open.some((r) => r.sender === request.sender);
    if (!tooMany) this.open.set(id, request);
    // The app has to have the request's name before it hears of it again, so nothing goes out in this call.
    void Promise.resolve()
      .then(() => (tooMany ? this.respond(request, CANCELLED, []) : this.show(request, title, options)))
      .catch(() => this.cancel(request));
    return { signature: "o", body: [request.handle] };
  }

  /** The request's path, which an app works out for itself from the token it gave. */
  private handleFor(sender: string, token: string | undefined, id: number): string {
    const at = `${REQUESTS}/${sender.replace(/^:/, "").replaceAll(".", "_")}`;
    const wanted = `${at}/${token}`;
    const free = token && /^[A-Za-z0-9_]+$/.test(token) && ![...this.open.values()].some((r) => r.handle === wanted);
    return free ? wanted : `${at}/imbatranim${id}`;
  }

  private async show(request: Request, title: string, options: Options): Promise<void> {
    const file = request.save ? pathOption(options, "current_file") : undefined;
    const folder = file ? dirname(file) : pathOption(options, "current_folder");
    const mode = request.save ? "save" : option(options, "directory", "b") ? "directory" : "open";
    const ask: FileAsk = {
      mode,
      title: title.trim().slice(0, MAX_TITLE) || TITLES[mode],
      multiple: request.multiple && mode === "open",
      extensions: request.filter && (await this.extensionsOf(request.filter)),
      suggestedName: request.save ? (option(options, "current_name", "s") ?? (file && basename(file))) : undefined,
      startIn: folder ? await this.placeOf(folder) : undefined,
    };
    if (!this.open.has(request.id)) return;
    if (!this.tab.show(request.id, ask)) this.cancel(request);
  }

  /** A folder as the tab names it. One outside the home comes out with a `..`, and the dialog opens in the home. */
  private async placeOf(folder: string): Promise<Choice> {
    const { rootDir } = await this.files.resolveSafe("home");
    return { root: "home", path: relative(rootDir, folder) };
  }

  /** The tab's answer: the chosen files, or none when the dialog was closed. */
  async answeredByUser(id: number, choices: Choice[]): Promise<void> {
    const request = this.open.get(id);
    if (!request) return;
    let uris: string[];
    try {
      const chosen = request.multiple ? choices : choices.slice(0, 1);
      uris = await Promise.all(chosen.map((choice) => this.addressOf(choice, request.save)));
    } catch {
      uris = [];
    }
    if (this.open.has(id)) this.end(request, uris.length > 0 ? CHOSEN : CANCELLED, uris);
  }

  /**
   * A chosen file's address, by the check of the Files routes: in the home,
   * and no link in its path leads out. Another root of Files counts where it
   * lies in the home. A file to save gets its folder made, as when the
   * desktop's own apps save one.
   */
  private async addressOf({ root, path }: Choice, save: boolean): Promise<string> {
    const { rootDir } = await this.files.resolveSafe("home");
    const named = await this.files.resolveSafe(root, path);
    const { abs } = await this.files.resolveSafe("home", relative(rootDir, named.abs));
    if (save) await makeFolders(dirname(abs));
    return pathToFileURL(abs).href;
  }

  /** The app takes its request back: the dialog goes, and nothing is said. Another app's request isn't its to close. */
  private closeByCall(call: Message): HandlerResult | undefined {
    if (call.member !== "Close" || (call.interface ?? REQUEST) !== REQUEST) return undefined;
    const request = [...this.open.values()].find((r) => r.handle === call.path && r.sender === call.sender);
    if (!request) return undefined;
    this.drop(request);
    return {};
  }

  /** An app left the bus: nobody waits for its dialog any more. */
  appLeft(sender: string): void {
    for (const request of [...this.open.values()]) if (request.sender === sender) this.drop(request);
  }

  /** The tab went, and its dialogs with it: every app hears "cancelled". */
  tabLeft(): void {
    for (const request of [...this.open.values()]) this.end(request, CANCELLED, []);
  }

  /** The bus is gone, and every app on it. */
  dispose(): void {
    for (const { timer } of this.open.values()) clearTimeout(timer);
    this.open.clear();
  }

  private cancel(request: Request): void {
    if (!this.open.has(request.id)) return;
    this.tab.takeAway(request.id);
    this.end(request, CANCELLED, []);
  }

  private drop(request: Request): void {
    this.forget(request);
    this.tab.takeAway(request.id);
  }

  private end(request: Request, code: number, uris: string[]): void {
    this.forget(request);
    this.respond(request, code, uris);
  }

  private forget(request: Request): void {
    clearTimeout(request.timer);
    this.open.delete(request.id);
  }

  /** `uris` is there when it is empty too: GTK reads it without a look at the code, and crashes on an answer without it. */
  private respond(request: Request, code: number, uris: string[]): void {
    const results: [string, Variant][] = [["uris", new Variant("as", uris)]];
    if (code === CHOSEN && request.filter) results.push(["current_filter", new Variant("(sa(us))", request.filter)]);
    this.signal({
      destination: request.sender,
      path: request.handle,
      interface: REQUEST,
      member: "Response",
      signature: "ua{sv}",
      body: [code, results],
    });
  }
}
