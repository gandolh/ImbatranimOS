import { ConflictException } from "@nestjs/common";
import type { ChildProcess } from "child_process";
import { EventEmitter } from "events";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { constants, PerformanceObserver, type PerformanceEntry } from "perf_hooks";
import v8 from "v8";
import { brotliCompressSync } from "zlib";
import type { WaylandGateway } from "../wayland/wayland.gateway";
import { SessionApps } from "../wayland/session-apps";
import {
  LinuxAppsService,
  parseLanguages,
  parseProfileList,
  resolveFileInHome,
  type OpenIcon,
} from "./linux-apps.service";
import { KeptNotifications } from "./kept-notifications";
import { OomKills } from "./oom";
import type { SessionBusService } from "./session-bus.service";

const mockSpawn = jest.fn<ChildProcess, unknown[]>();
const mockRun = jest.fn((...args: unknown[]) => {
  const { execFile } = jest.requireActual<typeof import("child_process")>("child_process");
  const { promisify } = jest.requireActual<typeof import("util")>("util");
  return (promisify(execFile) as (...a: unknown[]) => Promise<{ stdout: string; stderr: string }>)(...args);
});
jest.mock("child_process", (): typeof import("child_process") => {
  const actual = jest.requireActual<typeof import("child_process")>("child_process");
  const { promisify } = jest.requireActual<typeof import("util")>("util");
  const execFile = ((...args: unknown[]) => (actual.execFile as (...a: unknown[]) => unknown)(...args)) as never;
  Object.assign(execFile, {
    [promisify.custom]: (...args: unknown[]) => mockRun(...args),
  });
  return {
    ...actual,
    spawn: ((...args: unknown[]) => mockSpawn(...args)) as never,
    execFile,
  };
});

function finishing(code: number): ChildProcess {
  const child = Object.assign(new EventEmitter(), {
    pid: 5151,
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
  });
  setImmediate(() => child.emit("close", code, null));
  return child as unknown as ChildProcess;
}

/** An icon's type and content; closes its file. */
async function read(icon: Promise<OpenIcon>): Promise<{ type: string; body: string }> {
  const { file, type } = await icon;
  try {
    return { type, body: await file.readFile("utf8") };
  } finally {
    await file.close();
  }
}

const SESSION = "abcdefghijklmnop";
const COMMIT = "c".repeat(40);
const MINUTE = 60_000;

function machine() {
  const root = mkdtempSync(join(tmpdir(), "linux-apps-"));
  const indexDir = join(root, "index");
  const store = join(root, "store");
  const profile = join(root, "state", "profile");
  mkdirSync(indexDir, { recursive: true });
  mkdirSync(join(store, "aaa-firefox-159.0", "share", "applications"), {
    recursive: true,
  });
  mkdirSync(join(store, "aaa-firefox-159.0", "share", "icons", "hicolor", "128x128", "apps"), { recursive: true });
  mkdirSync(join(root, "state"), { recursive: true });
  symlinkSync(join(store, "aaa-firefox-159.0"), profile);
  writeFileSync(join(indexDir, "git-revision"), COMMIT + "\n");
  writeFileSync(join(root, "pin.env"), `NIXPKGS_RELEASE=nixos-26.05\nNIXPKGS_COMMIT=${COMMIT}\n`);
  const packages = {
    firefox: {
      meta: { description: "Web browser", license: { free: true } },
      pname: "firefox",
      system: "x86_64-linux",
      version: "159.0",
    },
    "fluent-icon-theme": {
      meta: { description: "Fluent icon theme for linux desktops", license: { free: true } },
      pname: "fluent-icon-theme",
      system: "x86_64-linux",
      version: "2025-08-21",
    },
    "whitesur-icon-theme": {
      meta: { description: "MacOS Big Sur style icon theme for linux desktops", license: { free: true } },
      pname: "whitesur-icon-theme",
      system: "x86_64-linux",
      version: "2026-09-10",
    },
  };
  writeFileSync(
    join(indexDir, "packages.json.br"),
    brotliCompressSync(Buffer.from(JSON.stringify({ packages, version: 2 }))),
  );
  const apps = join(store, "aaa-firefox-159.0", "share", "applications");
  writeFileSync(
    join(apps, "firefox.desktop"),
    [
      "[Desktop Entry]",
      "Type=Application",
      "Name=Firefox",
      "Name[ro]=Firefox (ro)",
      "Icon=firefox",
      "Exec=firefox --name firefox %U",
      "Actions=new-window;broken;",
      "[Desktop Action new-window]",
      "Name=New Window",
      "Name[ro]=Fereastră nouă",
      "Exec=firefox --new-window %U",
      "[Desktop Action broken]",
      "Name=Broken",
      'Exec="unclosed',
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(apps, "hidden.desktop"),
    "[Desktop Entry]\nType=Application\nName=Hidden\nExec=x\nNoDisplay=true\n",
  );
  writeFileSync(join(store, "aaa-firefox-159.0", "share", "icons", "hicolor", "128x128", "apps", "firefox.png"), "png");
  return {
    root,
    paths: {
      indexDir,
      pinFile: join(root, "pin.env"),
      profile,
      cacheDir: join(root, "cache"),
      store,
      xwaylandProfile: join(root, "state", "profiles", "imbatranim-xwayland"),
    },
  };
}

describe("LinuxAppsService", () => {
  let m: ReturnType<typeof machine>;
  let live: Set<string>;
  let apps: LinuxAppsService;
  let sessionApps: SessionApps;
  /** What the desktop's tab got; none is there unless a test opens one. */
  let toTab: { type: string; items?: object[] }[];
  let tabOpen: boolean;
  let kept: KeptNotifications;

  beforeEach(() => {
    m = machine();
    live = new Set([SESSION]);
    sessionApps = new SessionApps();
    toTab = [];
    tabOpen = false;
    kept = new KeptNotifications((_, message) => tabOpen && toTab.push(message as { type: string }) > 0);
    apps = new LinuxAppsService(
      {
        hasSession: (id: string) => live.has(id),
        x11Display: () => 3,
      } as unknown as WaylandGateway,
      sessionApps,
      { kept } as unknown as SessionBusService,
    );
    apps.paths = m.paths;
  });
  afterEach(() => {
    apps.onModuleDestroy();
    rmSync(m.root, { recursive: true, force: true });
    mockSpawn.mockReset();
  });

  it("builds the index once and searches it", async () => {
    expect((await apps.status()).index).toMatch(/building|ready/);
    expect(await apps.search("firefox")).toEqual([
      {
        attr: "firefox",
        pname: "firefox",
        version: "159.0",
        description: "Web browser",
        unfree: false,
      },
    ]);
    expect((await apps.status()).index).toBe("ready");
  });

  describe("the package list in memory", () => {
    const { NODE_PERFORMANCE_GC_MAJOR: MAJOR, NODE_PERFORMANCE_GC_FLAGS_FORCED: FORCED } = constants;
    let forced: number;
    let collections: PerformanceObserver;
    const turn = () => new Promise((resolve) => setImmediate(resolve));
    const count = (entries: PerformanceEntry[]) => {
      for (const { detail } of entries as (PerformanceEntry & { detail: { kind: number; flags: number } })[])
        if (detail.kind === MAJOR && detail.flags & FORCED) forced++;
    };
    /** The full collections somebody asked for since the test began. V8's own don't count. */
    const asked = async () => {
      for (let i = 0; i < 3; i++) await turn();
      count(collections.takeRecords());
      return forced;
    };

    beforeEach(() => {
      forced = 0;
      collections = new PerformanceObserver((list) => count(list.getEntries()));
      collections.observe({ entryTypes: ["gc"] });
      jest.useFakeTimers({
        doNotFake: [
          "Date",
          "hrtime",
          "nextTick",
          "performance",
          "queueMicrotask",
          "setImmediate",
          "clearImmediate",
          "setInterval",
          "clearInterval",
        ],
      });
    });
    afterEach(() => {
      collections.disconnect();
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    it("goes 5 minutes after the last search, and the next search reads it again", async () => {
      await apps.search("firefox");
      const list = new WeakRef(await apps.ensureIndex());
      jest.advanceTimersByTime(5 * MINUTE - 1);
      expect(await asked()).toBe(0);
      jest.advanceTimersByTime(1);
      expect(list.deref()).toBeUndefined();
      expect(await apps.search("firefox")).toHaveLength(1);
    });

    it("stays while somebody searches every few minutes", async () => {
      const list = await apps.ensureIndex();
      jest.advanceTimersByTime(4 * MINUTE);
      await apps.search("icon");
      jest.advanceTimersByTime(4 * MINUTE);
      expect(await apps.ensureIndex()).toBe(list);
      expect(await asked()).toBe(0);
    });

    it("is collected once each time it goes", async () => {
      await apps.search("firefox");
      await apps.search("icon");
      expect(await asked()).toBe(0);
      jest.advanceTimersByTime(5 * MINUTE);
      expect(await asked()).toBe(1);
      jest.advanceTimersByTime(30 * MINUTE);
      expect(await asked()).toBe(1);
      await apps.search("firefox");
      jest.advanceTimersByTime(5 * MINUTE);
      expect(await asked()).toBe(2);
    });

    it("goes all the same where a collection can't be asked for", async () => {
      jest.spyOn(v8, "setFlagsFromString").mockImplementation(() => undefined);
      const list = await apps.ensureIndex();
      jest.advanceTimersByTime(5 * MINUTE);
      const again = await apps.ensureIndex();
      expect(again).not.toBe(list);
      expect(again).toEqual(list);
      expect(await asked()).toBe(0);
    });

    it("is still ready after it went, and asking for the status doesn't read it back", async () => {
      await apps.search("firefox");
      jest.advanceTimersByTime(5 * MINUTE);
      expect((await apps.status()).index).toBe("ready");
      jest.advanceTimersByTime(5 * MINUTE);
      expect(await asked()).toBe(1);
      expect(await apps.search("firefox")).toHaveLength(1);
    });

    it("has failed, and isn't ready, when it can't be read again", async () => {
      await apps.search("firefox");
      jest.advanceTimersByTime(5 * MINUTE);
      writeFileSync(join(m.paths.cacheDir, `index-${COMMIT}.json`), "damaged");
      writeFileSync(join(m.paths.indexDir, "packages.json.br"), "damaged");
      await expect(apps.search("firefox")).rejects.toThrow();
      expect((await apps.status()).index).toBe("failed");
    });

    it("is read for a new pin, whose list nobody has asked for yet", async () => {
      await apps.search("firefox");
      jest.advanceTimersByTime(5 * MINUTE);
      const moved = "d".repeat(40);
      writeFileSync(m.paths.pinFile, `NIXPKGS_COMMIT=${moved}\n`);
      writeFileSync(join(m.paths.indexDir, "git-revision"), moved + "\n");
      apps.invalidateIndex();
      expect((await apps.status()).index).toBe("building");
      await apps.ensureIndex();
      expect((await apps.status()).index).toBe("ready");
    });
  });

  it("says so, and installs nothing, when the index is not from the pinned commit", async () => {
    writeFileSync(m.paths.pinFile, `NIXPKGS_COMMIT=${"d".repeat(40)}\n`);
    expect((await apps.status()).index).toBe("mismatch");
    await expect(apps.install("firefox", SESSION)).rejects.toThrow(/pin/);
  });

  it("refuses a made-up package without running anything", async () => {
    const spawn = mockSpawn;
    await expect(apps.install("no-such-package-xyz", SESSION)).rejects.toThrow(/no package no-such-package-xyz/);
    await expect(apps.install("firefox; rm -rf ~", SESSION)).rejects.toThrow(/not a package name/);
    expect(spawn).not.toHaveBeenCalled();
    expect(apps.getJob()).toBeNull();
  });

  it("changes nothing for a tab whose session is not live", async () => {
    const spawn = mockSpawn;
    await expect(apps.install("firefox", "zzzzzzzzzzzzzzzz")).rejects.toThrow(/session/);
    expect(() => apps.freeSpace("not a session")).toThrow(/session/);
    await expect(apps.launch("firefox", "zzzzzzzzzzzzzzzz")).rejects.toThrow(/session/);
    expect(spawn).not.toHaveBeenCalled();
  });

  it("lists Start entries from the profile, with their icons and actions", async () => {
    expect(await apps.launchers()).toEqual([
      {
        id: "firefox",
        name: "Firefox",
        comment: "",
        hasIcon: true,
        actions: [{ id: "new-window", name: "New Window" }],
        opens: [],
      },
    ]);
    expect(await read(apps.icon("firefox"))).toEqual({ type: "image/png", body: "png" });
    await expect(apps.icon("../../etc/passwd")).rejects.toThrow(/No icon/);
  });

  describe("with the desktop's icon theme", () => {
    beforeEach(() => {
      const share = join(m.paths.profile, "share");
      const apps = join(share, "icons", "Flat", "128", "apps");
      mkdirSync(apps, { recursive: true });
      writeFileSync(
        join(share, "icons", "Flat", "index.theme"),
        "[Icon Theme]\nName=Flat\nInherits=hicolor\nDirectories=128/apps\n[128/apps]\nSize=128\n",
      );
      writeFileSync(join(apps, "firefox.svg"), "<svg/>");
      writeFileSync(join(apps, "iconless.svg"), "<svg/>");
      for (const [id, icon] of [
        ["iconless", "iconless"],
        ["own", "own"],
      ])
        writeFileSync(
          join(share, "applications", `${id}.desktop`),
          `[Desktop Entry]\nType=Application\nName=${id}\nExec=${id}\nIcon=${icon}\n`,
        );
      writeFileSync(join(share, "icons", "hicolor", "128x128", "apps", "own.png"), "own");
    });

    it("gives a Linux app the theme's icon, and its own when the theme has none", async () => {
      expect(await read(apps.icon("firefox", "Flat"))).toEqual({ type: "image/svg+xml", body: "<svg/>" });
      expect(await read(apps.icon("own", "Flat"))).toEqual({ type: "image/png", body: "own" });
      expect(await read(apps.icon("firefox", "NotInstalled"))).toEqual({ type: "image/png", body: "png" });
      expect(await read(apps.icon("firefox"))).toEqual({ type: "image/png", body: "png" });
    });

    it("says an entry has an icon when only the theme has one for it", async () => {
      const withIcon = async (theme?: string) =>
        (await apps.launchers([], theme)).filter((l) => l.hasIcon).map((l) => l.id);
      expect(await withIcon("Flat")).toEqual(["firefox", "iconless", "own"]);
      expect(await withIcon()).toEqual(["firefox", "own"]);
    });

    it("never answers for the desktop's own apps with an installed app's icon", async () => {
      expect(await read(apps.themeIcon("Flat", "no-such-icon,firefox"))).toMatchObject({ body: "<svg/>" });
      await expect(apps.themeIcon("Flat", "own")).rejects.toThrow(/No icon/);
      await expect(apps.themeIcon("hicolor", "own")).rejects.toThrow(/No icon/);
      await expect(apps.themeIcon("Flat", undefined)).rejects.toThrow(/No icon/);
    });
  });

  it("starts a launcher's Exec, field codes removed, in its own group, for the session", async () => {
    const fake = {
      pid: 4242,
      once: jest.fn((ev: string, cb: () => void) => ev === "spawn" && cb()),
      unref: jest.fn(),
    };
    mockSpawn.mockReturnValue(fake as never);
    const spawn = mockSpawn;
    await expect(apps.launch("firefox", SESSION)).resolves.toEqual({
      pid: 4242,
    });
    const [cmd, args, opts] = spawn.mock.calls[0] as [string, string[], object];
    expect(cmd).toBe("firefox");
    expect(args).toEqual(["--name", "firefox"]);
    expect(opts).toMatchObject({ detached: true });
    expect((opts as { env: NodeJS.ProcessEnv }).env.WAYLAND_DISPLAY).toBe(`wayland-${SESSION}`);
    expect((opts as { env: NodeJS.ProcessEnv }).env.DISPLAY).toBe(":3");
    expect(sessionApps.groups(SESSION)).toEqual([4242]);
  });

  it("tells the next tab that an app was stopped for memory while no tab was there", async () => {
    const happened = jest.spyOn(OomKills.prototype, "happened").mockReturnValue(true);
    const child = Object.assign(new EventEmitter(), { pid: 4242, unref: () => undefined, exitCode: null });
    mockSpawn.mockReturnValue(child as unknown as ChildProcess);
    const launched = apps.launch("firefox", SESSION);
    await new Promise((resolve) => setImmediate(resolve));
    while (child.listenerCount("spawn") === 0) await new Promise((resolve) => setImmediate(resolve));
    child.emit("spawn");
    await launched;
    kept.held(SESSION);
    child.emit("exit", null, "SIGKILL");
    happened.mockRestore();
    tabOpen = true;
    kept.fromTab(SESSION, { type: "notifications_ready" });
    expect(toTab).toHaveLength(1);
    expect(toTab[0].items).toEqual([
      expect.objectContaining({ type: "app_stopped", app: "Firefox", reason: "memory" }),
    ]);
  });

  it("gives one start the desktop's id for it, and the next start none", async () => {
    const fake = { pid: 4242, once: jest.fn((ev: string, cb: () => void) => ev === "spawn" && cb()), unref: jest.fn() };
    mockSpawn.mockReturnValue(fake as never);
    const envOf = (call: number) => (mockSpawn.mock.calls[call]?.[2] as { env: NodeJS.ProcessEnv }).env;
    await apps.launch("firefox", SESSION, "new-window", undefined, "3f0c8a52-6f0e-4a55");
    expect(envOf(0)).toMatchObject({
      XDG_ACTIVATION_TOKEN: "3f0c8a52-6f0e-4a55",
      DESKTOP_STARTUP_ID: "3f0c8a52-6f0e-4a55",
    });
    await apps.launch("firefox", SESSION);
    expect(envOf(1)).not.toHaveProperty("XDG_ACTIVATION_TOKEN");
    expect(envOf(1)).not.toHaveProperty("DESKTOP_STARTUP_ID");
  });

  it("starts a launcher with its GSettings in the keyfile, where the desktop's icon theme is written", async () => {
    const kept = { state: process.env.NIX_STATE_HOME, home: process.env.HOME };
    process.env.NIX_STATE_HOME = join(m.root, "state");
    process.env.HOME = join(m.root, "home");
    try {
      mockSpawn.mockReturnValue({
        pid: 4243,
        once: jest.fn((ev: string, cb: () => void) => ev === "spawn" && cb()),
        unref: jest.fn(),
      } as never);
      await apps.launch("firefox", SESSION);
      const [, , opts] = mockSpawn.mock.calls[0] as [string, string[], { env: NodeJS.ProcessEnv }];
      expect(opts.env.GSETTINGS_BACKEND).toBe("keyfile");
    } finally {
      if (kept.state === undefined) delete process.env.NIX_STATE_HOME;
      else process.env.NIX_STATE_HOME = kept.state;
      if (kept.home === undefined) delete process.env.HOME;
      else process.env.HOME = kept.home;
    }
  });

  describe("as an Open with handler", () => {
    let home: string;
    let outside: string;
    const oldHome = process.env.FILES_ROOT;
    const fake = () => ({
      pid: 4242,
      once: jest.fn((ev: string, cb: () => void) => ev === "spawn" && cb()),
      unref: jest.fn(),
    });

    beforeEach(() => {
      const share = join(m.paths.profile, "share");
      mkdirSync(join(share, "mime"), { recursive: true });
      writeFileSync(
        join(share, "mime", "globs2"),
        "50:application/vnd.oasis.opendocument.text:*.odt\n50:application/rtf:*.rtf\n",
      );
      writeFileSync(
        join(share, "applications", "writer.desktop"),
        [
          "[Desktop Entry]",
          "Type=Application",
          "Name=Writer",
          "Exec=soffice --writer %U",
          "MimeType=application/vnd.oasis.opendocument.text;application/rtf;",
        ].join("\n"),
      );
      writeFileSync(
        join(share, "applications", "clock.desktop"),
        ["[Desktop Entry]", "Type=Application", "Name=Clock", "Exec=clock", "MimeType=application/rtf;"].join("\n"),
      );
      home = realpathSync(mkdtempSync(join(tmpdir(), "home-")));
      outside = realpathSync(mkdtempSync(join(tmpdir(), "outside-")));
      process.env.FILES_ROOT = home;
      writeFileSync(join(home, "letter.odt"), "x");
      writeFileSync(join(outside, "secret.odt"), "x");
      symlinkSync(join(outside, "secret.odt"), join(home, "link.odt"));
    });
    afterEach(() => {
      if (oldHome === undefined) delete process.env.FILES_ROOT;
      else process.env.FILES_ROOT = oldHome;
      rmSync(home, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    });

    it("lists the types an entry opens, and none for an entry that takes no file", async () => {
      const list = await apps.launchers();
      expect(list.find((l) => l.id === "writer")?.opens).toEqual(["odt", "rtf"]);
      expect(list.find((l) => l.id === "clock")?.opens).toEqual([]);
      expect(list.find((l) => l.id === "firefox")?.opens).toEqual([]);
    });

    it("hands the entry's Exec the file, as a path or a URL by its field code", async () => {
      mockSpawn.mockReturnValue(fake() as never);
      await apps.launch("writer", SESSION, undefined, {
        root: "home",
        path: "letter.odt",
      });
      const [cmd, args] = mockSpawn.mock.calls[0] as [string, string[]];
      expect(cmd).toBe("soffice");
      expect(args).toEqual(["--writer", `file://${join(home, "letter.odt")}`]);
    });

    it("starts with no file as before, and refuses a file for an entry that takes none", async () => {
      mockSpawn.mockReturnValue(fake() as never);
      await apps.launch("writer", SESSION);
      expect((mockSpawn.mock.calls[0] as [string, string[]])[1]).toEqual(["--writer"]);
      await expect(
        apps.launch("clock", SESSION, undefined, {
          root: "home",
          path: "letter.odt",
        }),
      ).rejects.toThrow(/does not open files/);
      expect(mockSpawn).toHaveBeenCalledTimes(1);
    });

    it("refuses a file outside the home, whatever the way there, with one answer", async () => {
      const tries = [
        "../" + outside.split("/").pop()! + "/secret.odt",
        join(outside, "secret.odt"),
        "link.odt",
        "missing.odt",
        ".",
        "/etc/passwd",
        "a\0b",
      ];
      const messages = new Set<string>();
      for (const path of tries) {
        const err = await resolveFileInHome("home", path).catch((e: Error) => e);
        expect(err).toBeInstanceOf(Error);
        messages.add((err as Error).message);
        await expect(apps.launch("writer", SESSION, undefined, { root: "home", path })).rejects.toThrow();
      }
      expect([...messages]).toEqual(["That file cannot be opened"]);
      expect(mockSpawn).not.toHaveBeenCalled();
    });

    it("takes an absolute path that is inside the home", async () => {
      await expect(resolveFileInHome("home", join(home, "letter.odt"))).resolves.toBe(join(home, "letter.odt"));
    });
  });

  const settled = async () => {
    while (apps.getJob()?.state === "running") await new Promise((r) => setImmediate(r));
    return apps.getJob()!;
  };
  const pathInfo = (lines: string[]) =>
    mockRun.mockImplementationOnce((cmd: unknown, args: unknown) => {
      expect([cmd, ...(args as string[]).slice(0, 2)]).toEqual(["nix", "path-info", "--recursive"]);
      return Promise.resolve({ stdout: lines.join("\n"), stderr: "" });
    });

  it("installs Xwayland after an app that speaks X11, in its own profile", async () => {
    mockSpawn.mockImplementation(() => finishing(0));
    pathInfo(["/nix/store/" + "a".repeat(32) + "-libx11-1.8.14"]);
    await apps.install("firefox", SESSION);
    const job = await settled();
    expect(job.state).toBe("done");
    const commands = mockSpawn.mock.calls.map((c) => c[1] as string[]);
    expect(commands).toEqual([
      ["profile", "add", "nixpkgs#firefox"],
      ["profile", "add", "--profile", m.paths.xwaylandProfile, "nixpkgs#xwayland"],
    ]);
    expect(job.log).toMatch(/Xwayland comes with it/);
  });

  it("leaves Xwayland out after an app that speaks only Wayland", async () => {
    mockSpawn.mockImplementation(() => finishing(0));
    pathInfo(["/nix/store/" + "a".repeat(32) + "-wayland-1.25.0"]);
    await apps.install("firefox", SESSION);
    expect((await settled()).state).toBe("done");
    expect(mockSpawn).toHaveBeenCalledTimes(1);
  });

  it("gives each icon theme a priority of its own, and an app none", async () => {
    mockSpawn.mockImplementation(() => finishing(0));
    for (const attr of ["fluent-icon-theme", "whitesur-icon-theme", "firefox"]) {
      pathInfo(["/nix/store/" + "a".repeat(32) + "-wayland-1.25.0"]);
      await apps.install(attr, SESSION);
      expect((await settled()).state).toBe("done");
    }
    expect(mockSpawn.mock.calls.map((c) => c[1])).toEqual([
      ["profile", "add", "--priority", "8", "nixpkgs#fluent-icon-theme"],
      ["profile", "add", "--priority", "9", "nixpkgs#whitesur-icon-theme"],
      ["profile", "add", "nixpkgs#firefox"],
    ]);
  });

  it("runs one of two installs that start at the same moment and refuses the other", async () => {
    const children: EventEmitter[] = [];
    mockSpawn.mockImplementation(() => {
      const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
      children.push(child);
      return child as unknown as ChildProcess;
    });
    const both = await Promise.allSettled([apps.install("firefox", SESSION), apps.install("firefox", SESSION)]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const refused = both.flatMap((r) => (r.status === "rejected" ? [r.reason as unknown] : []));
    expect(refused.map((e) => (e instanceof ConflictException ? [e.getStatus(), e.message] : e))).toEqual([
      [409, "Another install or removal is running. Wait for it to finish."],
    ]);
    expect(mockSpawn.mock.calls.map((c) => c[1])).toEqual([["profile", "add", "nixpkgs#firefox"]]);
    pathInfo(["/nix/store/" + "a".repeat(32) + "-wayland-1.25.0"]);
    children[0].emit("close", 0, null);
    expect((await settled()).state).toBe("done");
  });

  it("removes Xwayland with the last app that speaks X11", async () => {
    const bin = join(m.paths.xwaylandProfile, "bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "Xwayland"), "");
    mockRun.mockImplementationOnce(() =>
      Promise.resolve({
        stdout: JSON.stringify({ elements: { firefox: {} } }),
        stderr: "",
      }),
    );
    mockSpawn.mockImplementation(() => finishing(0));
    pathInfo([]);
    await apps.remove("firefox", SESSION);
    expect((await settled()).state).toBe("done");
    expect(mockSpawn.mock.calls.map((c) => c[1])).toEqual([
      ["profile", "remove", "firefox"],
      ["profile", "remove", "--profile", m.paths.xwaylandProfile, "--all"],
    ]);
  });

  it("starts one of a launcher's actions the same way, and only one it has", async () => {
    const fake = {
      pid: 4343,
      once: jest.fn((ev: string, cb: () => void) => ev === "spawn" && cb()),
      unref: jest.fn(),
    };
    mockSpawn.mockReturnValue(fake as never);
    await expect(apps.launch("firefox", SESSION, "new-window")).resolves.toEqual({
      pid: 4343,
    });
    const [cmd, args] = mockSpawn.mock.calls[0] as [string, string[]];
    expect([cmd, ...args]).toEqual(["firefox", "--new-window"]);
    expect(sessionApps.groups(SESSION)).toEqual([4343]);

    await expect(apps.launch("firefox", SESSION, "nope")).rejects.toThrow(/no such action/);
    await expect(apps.launch("firefox", SESSION, "../x")).rejects.toThrow(/no such action/);
    await expect(apps.launch("firefox", SESSION, "broken")).rejects.toThrow(/No such Linux app/);
    await expect(apps.launch("firefox", "zzzzzzzzzzzzzzzz", "new-window")).rejects.toThrow(/session/);
    expect(mockSpawn).toHaveBeenCalledTimes(1);
  });
});

describe("Start entries in the browser's languages", () => {
  let m: ReturnType<typeof machine>;
  let apps: LinuxAppsService;

  beforeEach(() => {
    m = machine();
    apps = new LinuxAppsService(
      {
        hasSession: () => true,
        x11Display: () => null,
      } as unknown as WaylandGateway,
      new SessionApps(),
      {} as SessionBusService,
    );
    apps.paths = m.paths;
  });

  afterEach(() => {
    apps.onModuleDestroy();
    rmSync(m.root, { recursive: true, force: true });
  });

  it("names entries and actions in the first language they have", async () => {
    const [firefox] = await apps.launchers(["ro-RO", "en"]);
    expect(firefox.name).toBe("Firefox (ro)");
    expect(firefox.actions).toEqual([{ id: "new-window", name: "Fereastră nouă" }]);
    const [plain] = await apps.launchers(["de-DE"]);
    expect(plain.name).toBe("Firefox");
  });

  it("reads the languages the desktop sends, and ignores what is not one", () => {
    expect(parseLanguages("ro-RO, ro,en")).toEqual(["ro-RO", "ro", "en"]);
    expect(parseLanguages("ro;q=0.9,*,<x>,sr-Latn-RS")).toEqual(["sr-Latn-RS"]);
    expect(parseLanguages(undefined)).toEqual([]);
    expect(parseLanguages(["ro"])).toEqual([]);
    expect(parseLanguages(Array(20).fill("en").join(","))).toHaveLength(10);
  });
});

describe("reading the profile's list", () => {
  it("takes each element with its attribute, version and source", () => {
    const json = JSON.stringify({
      elements: {
        firefox: {
          attrPath: "legacyPackages.x86_64-linux.firefox",
          originalUrl: "flake:nixpkgs",
          storePaths: ["/nix/store/abc-firefox-159.0"],
        },
        "CuboCore.corefm": {
          attrPath: "legacyPackages.x86_64-linux.CuboCore.corefm",
          storePaths: ["/nix/store/def-corefm-5.0.0"],
        },
      },
      version: 3,
    });
    expect(parseProfileList(json)).toEqual([
      {
        name: "CuboCore.corefm",
        attr: "CuboCore.corefm",
        version: "5.0.0",
        nixpkgs: false,
        commit: null,
      },
      { name: "firefox", attr: "firefox", version: "159.0", nixpkgs: true, commit: null },
    ]);
    expect(parseProfileList("not json")).toEqual([]);
  });

  it("reads the version from the package's own path when an output comes first", () => {
    const json = JSON.stringify({
      elements: {
        gimp: {
          attrPath: "legacyPackages.x86_64-linux.gimp",
          originalUrl: "flake:nixpkgs",
          storePaths: ["/nix/store/aaaa-gimp-3.0.8-man", "/nix/store/bbbb-gimp-3.0.8"],
        },
      },
    });
    expect(parseProfileList(json)[0].version).toBe("3.0.8");
  });

  it("reads the version of a wrapper that is the element's only path", () => {
    const json = JSON.stringify({
      elements: {
        libreoffice: {
          attrPath: "legacyPackages.x86_64-linux.libreoffice",
          storePaths: ["/nix/store/cccc-libreoffice-25.8.5.2-wrapped"],
        },
      },
    });
    expect(parseProfileList(json)[0].version).toBe("25.8.5.2");
  });

  it("keeps Firefox's version, and shows none when no path carries one", () => {
    const json = JSON.stringify({
      elements: {
        firefox: { storePaths: ["/nix/store/dddd-firefox-159.0", "/nix/store/eeee-firefox-159.0-man"] },
        "some-tool": { storePaths: ["/nix/store/ffff-some-tool-man", "/nix/store/gggg-some-tool"] },
        empty: { storePaths: [] },
      },
    });
    const byName = Object.fromEntries(parseProfileList(json).map((a) => [a.name, a.version]));
    expect(byName).toEqual({ firefox: "159.0", "some-tool": "", empty: "" });
  });

  it("keeps the commit each app was built from, from its locked url", () => {
    // As `nix profile list --json` printed it in the dev container (Nix 2.31.5), 2026-12-16.
    const url =
      "github:NixOS/nixpkgs/ff8c1669a92f2e940794464130164ea73ed8c9a6?narHash=sha256-8pBgmprtVWV3hA7J31K7NwHl9W8G9B27mjrBEAHa/yM%3D";
    const json = JSON.stringify({
      elements: {
        firefox: {
          active: true,
          attrPath: "legacyPackages.x86_64-linux.firefox",
          originalUrl: "flake:nixpkgs",
          outputs: null,
          priority: 4,
          storePaths: ["/nix/store/14gnnns8a8m8pfjwdy182ijwz46jf28x-firefox-162.0"],
          url,
        },
        gimp: {
          active: true,
          attrPath: "legacyPackages.x86_64-linux.gimp",
          originalUrl: "flake:nixpkgs",
          outputs: null,
          priority: 5,
          storePaths: [
            "/nix/store/93af5b083rpvnh1z20jh7rs6qx4m1dl9-gimp-3.2.8-man",
            "/nix/store/y0r3hxpj8z5wsrbhz9l6518w84kv1jb6-gimp-3.2.8",
          ],
          url: "github:NixOS/nixpkgs/7dcdd87373d72e7a2173e4db02e20d3d7f495cfd",
        },
        hello: {
          attrPath: "packages.x86_64-linux.hello",
          originalUrl: "github:someone/flake",
          storePaths: ["/nix/store/hhhh-hello-2.12"],
          url: "github:someone/flake/ff8c1669a92f2e940794464130164ea73ed8c9a6",
        },
        short: {
          originalUrl: "flake:nixpkgs",
          storePaths: ["/nix/store/iiii-short-1.0"],
          url: "github:NixOS/nixpkgs/ff8c1669a92f",
        },
        unlocked: { originalUrl: "flake:nixpkgs", storePaths: ["/nix/store/jjjj-unlocked-1.0"] },
      },
      version: 3,
    });
    const byName = Object.fromEntries(parseProfileList(json).map((a) => [a.name, a.commit]));
    expect(byName).toEqual({
      firefox: "ff8c1669a92f2e940794464130164ea73ed8c9a6",
      gimp: "7dcdd87373d72e7a2173e4db02e20d3d7f495cfd",
      hello: null,
      short: null,
      unlocked: null,
    });
  });
});
