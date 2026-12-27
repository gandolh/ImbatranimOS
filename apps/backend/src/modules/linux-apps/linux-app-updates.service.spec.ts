import type { ChildProcess } from "child_process";
import { EventEmitter } from "events";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { brotliCompressSync } from "zlib";
import type { WaylandGateway } from "../wayland/wayland.gateway";
import { SessionApps } from "../wayland/session-apps";
import { LinuxAppUpdatesService } from "./linux-app-updates.service";
import { LinuxAppsService } from "./linux-apps.service";
import type { Pin } from "./pins";
import type { SessionBusService } from "./session-bus.service";

const mockSpawn = jest.fn<ChildProcess, unknown[]>();
const mockRun = jest.fn<Promise<{ stdout: string; stderr: string }>, unknown[]>();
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

const SESSION = "abcdefghijklmnop";
const A: Pin = {
  release: "nixos-26.05",
  snapshot: "nixos-26.05.13446.7dcdd87373d7",
  commit: "7dcdd87373d72e7a2173e4db02e20d3d7f495cfd",
};
const B: Pin = {
  release: "nixos-26.05",
  snapshot: "nixos-26.05.13627.c56a87d8e41c",
  commit: "c56a87d8e41ce69bd2af57eb35dcc117a9dfca33",
};
const C: Pin = {
  release: "nixos-26.05",
  snapshot: `nixos-26.05.13700.${"d".repeat(12)}`,
  commit: "d".repeat(40),
};
const U: Pin = {
  release: "nixos-26.11",
  snapshot: `nixos-26.11.10.${"e".repeat(12)}`,
  commit: "e".repeat(40),
};
const V: Pin = {
  release: "nixos-26.11",
  snapshot: `nixos-26.11.5.${"f".repeat(12)}`,
  commit: "f".repeat(40),
};
const X: Pin = {
  release: "nixos-26.11",
  snapshot: `nixos-26.11.8.${"8".repeat(12)}`,
  commit: "8".repeat(40),
};
const W: Pin = {
  release: "nixos-26.11",
  snapshot: `nixos-26.11.20.${"9".repeat(12)}`,
  commit: "9".repeat(40),
};
/** A commit older than every pin here, with no list on the machine. */
const OLD = "0".repeat(40);

function packageList(versions: Record<string, string>): Buffer {
  const packages = Object.fromEntries(
    Object.entries(versions).map(([attr, version]) => [
      attr,
      {
        pname: attr,
        version,
        system: "x86_64-linux",
        meta: { description: attr },
      },
    ]),
  );
  return brotliCompressSync(Buffer.from(JSON.stringify({ packages, version: 2 })));
}

const VERSIONS: Record<string, Record<string, string>> = {
  [A.commit]: { firefox: "159.0", xterm: "410" },
  [B.commit]: { firefox: "159.0.1", xterm: "410" },
  [C.commit]: { firefox: "159.0.2", xterm: "411" },
  [U.commit]: { firefox: "160.0", xterm: "412" },
  [V.commit]: { firefox: "160.0", xterm: "411" },
  [X.commit]: { firefox: "160.0", xterm: "411" },
  [W.commit]: { firefox: "160.1", xterm: "412" },
};
const LISTS: Record<string, Buffer> = Object.fromEntries(
  Object.entries(VERSIONS).map(([commit, versions]) => [commit, packageList(versions)]),
);

/** A profile element as Nix built it: the commit its lock names, and the version in its store path. */
type Built = { commit: string | null; version: string };

function machine() {
  const root = mkdtempSync(join(tmpdir(), "linux-updates-"));
  const indexDir = join(root, "index");
  const profiles = join(root, "state", "profiles");
  mkdirSync(indexDir, { recursive: true });
  mkdirSync(profiles, { recursive: true });
  writeFileSync(join(indexDir, "git-revision"), A.commit + "\n");
  writeFileSync(join(indexDir, "packages.json.br"), LISTS[A.commit]);
  writeFileSync(
    join(root, "pin.env"),
    `NIXPKGS_RELEASE=${A.release}\nNIXPKGS_SNAPSHOT=${A.snapshot}\nNIXPKGS_COMMIT=${A.commit}\n`,
  );
  symlinkSync(join(root, "store-profile-1"), join(profiles, "profile-1-link"));
  symlinkSync("profile-1-link", join(profiles, "profile"));
  symlinkSync(join(profiles, "profile"), join(root, "state", "profile"));
  return {
    root,
    profiles,
    paths: {
      indexDir,
      pinFile: join(root, "pin.env"),
      profile: join(root, "state", "profile"),
      cacheDir: join(root, "cache"),
      store: join(root, "store"),
      xwaylandProfile: join(profiles, "imbatranim-xwayland"),
    },
  };
}

function finishing(code: number): ChildProcess {
  const child = Object.assign(new EventEmitter(), {
    pid: 5151,
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
  });
  setImmediate(() => child.emit("close", code, null));
  return child as unknown as ChildProcess;
}

describe("LinuxAppUpdatesService", () => {
  let m: ReturnType<typeof machine>;
  let apps: LinuxAppsService;
  let updates: LinuxAppUpdatesService;
  let registry: string | null;
  let channels: Record<string, Pin>;
  let failing: RegExp | null;
  /** The user profile's elements in each generation. */
  let profileAt: Record<number, Record<string, Built>>;

  const generationOf = (name: string) => Number(/-(\d+)-link$/.exec(readlinkSync(join(m.profiles, name)))?.[1]);
  const generations = (name: string) =>
    readdirSync(m.profiles)
      .map((f) => new RegExp(`^${name}-(\\d+)-link$`).exec(f)?.[1])
      .filter(Boolean)
      .map(Number)
      .sort();
  const setGeneration = (name: string, n: number) => {
    const link = join(m.profiles, `${name}-${n}-link`);
    if (!lstatSync(link, { throwIfNoEntry: false })) symlinkSync(join(m.root, `store-${name}-${n}`), link);
    unlinkSync(join(m.profiles, name));
    symlinkSync(`${name}-${n}-link`, join(m.profiles, name));
  };

  const commands = () =>
    mockSpawn.mock.calls.map((c) => [c[0], ...(c[1] as string[])].join(" ").replaceAll(m.root, "<root>"));
  /** What `nixpkgs` resolves to: the user registry's entry, else the image's pin. */
  const resolvedCommit = () =>
    registry?.split("/").pop() ?? /NIXPKGS_COMMIT=(\w+)/.exec(readFileSync(m.paths.pinFile, "utf8"))?.[1] ?? "";
  /** A new image with its own pin and list, then a start: the service's memory is new and reconcile runs. */
  const imageOn = async (pin: Pin) => {
    writeFileSync(
      m.paths.pinFile,
      `NIXPKGS_RELEASE=${pin.release}\nNIXPKGS_SNAPSHOT=${pin.snapshot}\nNIXPKGS_COMMIT=${pin.commit}\n`,
    );
    writeFileSync(join(m.paths.indexDir, "git-revision"), pin.commit + "\n");
    writeFileSync(join(m.paths.indexDir, "packages.json.br"), LISTS[pin.commit]);
    apps.invalidateIndex();
    await updates.reconcile();
  };
  const pinsFile = () => readFileSync(join(m.paths.cacheDir, "pins.json"), "utf8");

  beforeEach(() => {
    m = machine();
    registry = null;
    failing = null;
    channels = { "nixos-26.05": B };
    profileAt = {
      1: {
        firefox: { commit: A.commit, version: "159.0" },
        xterm: { commit: A.commit, version: "410" },
      },
    };
    mockSpawn.mockImplementation((cmd: unknown, a: unknown) => {
      const args = a as string[];
      const line = [cmd, ...args].join(" ");
      if (failing?.test(line)) return finishing(1);
      const at = args.indexOf("--profile");
      const name = at >= 0 && args[at + 1] === m.paths.xwaylandProfile ? "imbatranim-xwayland" : "profile";
      if (args[0] === "registry" && args[1] === "add") registry = args[3];
      if (args[0] === "registry" && args[1] === "remove") registry = null;
      if (args[0] === "profile" && args[1] === "upgrade") {
        const before = name === "profile" ? profileAt[generationOf("profile")] : null;
        const next = Math.max(...generations(name)) + 1;
        setGeneration(name, next);
        if (before) {
          const commit = resolvedCommit();
          const named = args.slice(2).filter((x) => !x.startsWith("--"));
          profileAt[next] = Object.fromEntries(
            Object.entries(before).map(([n, b]) => [
              n,
              named.includes(n) ? { commit, version: VERSIONS[commit]?.[n] ?? b.version } : b,
            ]),
          );
        }
      }
      if (args[0] === "profile" && args[1] === "rollback") setGeneration(name, Number(args[args.indexOf("--to") + 1]));
      return finishing(0);
    });
    mockRun.mockImplementation((cmd: unknown, args: unknown) => {
      const a = args as string[];
      if (a[0] === "profile" && a[1] === "list")
        return Promise.resolve({
          stdout: JSON.stringify({
            elements: Object.fromEntries(
              Object.entries(profileAt[generationOf("profile")] ?? {}).map(([n, b]) => [
                n,
                {
                  attrPath: `legacyPackages.x86_64-linux.${n}`,
                  originalUrl: "flake:nixpkgs",
                  storePaths: [`/nix/store/abc-${n}-${b.version}`],
                  ...(b.commit ? { url: `github:NixOS/nixpkgs/${b.commit}?narHash=sha256-x` } : {}),
                },
              ]),
            ),
            version: 3,
          }),
          stderr: "",
        });
      return Promise.resolve({ stdout: "", stderr: "" });
    });
    apps = new LinuxAppsService(
      {
        hasSession: (id: string) => id === SESSION,
      } as unknown as WaylandGateway,
      new SessionApps(),
      {} as SessionBusService,
    );
    apps.paths = m.paths;
    updates = new LinuxAppUpdatesService(apps);
    updates.fetch = (url: string) => {
      const u = url;
      const channel = /^https:\/\/channels\.nixos\.org\/(.+)$/.exec(u)?.[1];
      const pin = channel ? channels[channel] : undefined;
      if (pin)
        return Promise.resolve(
          new Response(null, {
            status: 302,
            headers: {
              location: `https://releases.nixos.org/nixos/${pin.release.slice(6)}/${pin.snapshot}`,
            },
          }),
        );
      const rev = /\/(nixos-[^/]+)\/git-revision$/.exec(u)?.[1];
      const found = Object.values(channels).find((p) => p.snapshot === rev);
      return Promise.resolve(found ? new Response(found.commit) : new Response("", { status: 404 }));
    };
    updates.download = (url: string, dest: string) => {
      const snap = /\/(nixos-[^/]+)\/packages\.json\.br$/.exec(url)?.[1];
      const found = Object.values(channels).find((p) => p.snapshot === snap);
      if (!found) return Promise.reject(new Error("HTTP 404"));
      writeFileSync(dest, LISTS[found.commit]);
      return Promise.resolve();
    };
  });

  afterEach(() => {
    apps.onModuleDestroy();
    rmSync(m.root, { recursive: true, force: true });
    mockSpawn.mockReset();
    mockRun.mockReset();
  });

  const settled = async () => {
    while (apps.getJob()?.state === "running") await new Promise((r) => setImmediate(r));
    return apps.getJob()!;
  };
  const check = async () => {
    updates.check();
    const job = await settled();
    expect(job.error).toBeNull();
  };
  const update = async (pin: Pin, kind: "update" | "upgrade" = "update") => {
    await updates.move(kind, pin.commit, SESSION);
    return settled();
  };

  it("finds a newer snapshot and lists the apps whose versions change", async () => {
    await check();
    const status = await updates.status();
    expect(status.current).toEqual({ ...A, fromImage: true });
    expect(status.checkedAt).toEqual(expect.any(Number));
    expect(status.update).toEqual({
      ...B,
      changes: [{ name: "firefox", from: "159.0", to: "159.0.1" }],
      missing: [],
      rebuilt: 1,
    });
    expect(status.upgrade).toBeNull();
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it("offers a newer release separately", async () => {
    channels["nixos-26.11"] = U;
    await check();
    const status = await updates.status();
    expect(status.update?.snapshot).toBe(B.snapshot);
    expect(status.upgrade?.snapshot).toBe(U.snapshot);
    expect(status.upgrade?.changes).toEqual([
      { name: "firefox", from: "159.0", to: "160.0" },
      { name: "xterm", from: "410", to: "412" },
    ]);
  });

  it("moves the pin and every app, and Go back restores both", async () => {
    await check();
    expect((await update(B)).state).toBe("done");
    expect(commands()).toEqual([
      `nix registry add nixpkgs github:NixOS/nixpkgs/${B.commit}`,
      "nix profile upgrade firefox xterm",
      "nix store gc",
    ]);
    expect(registry).toBe(`github:NixOS/nixpkgs/${B.commit}`);
    expect(generationOf("profile")).toBe(2);
    let status = await updates.status();
    expect(status.current).toEqual({ ...B, fromImage: false });
    expect(status.previous).toEqual(A);
    expect(status.update).toBeNull();
    expect((await apps.search("firefox"))[0].version).toBe("159.0.1");

    mockSpawn.mockClear();
    await updates.goBack(SESSION);
    expect((await settled()).state).toBe("done");
    expect(commands()).toEqual(["nix registry remove nixpkgs", "nix profile rollback --to 1"]);
    expect(registry).toBeNull();
    expect(generationOf("profile")).toBe(1);
    status = await updates.status();
    expect(status.current).toEqual({ ...A, fromImage: true });
    expect(status.previous).toEqual(B);
    expect((await apps.search("firefox"))[0].version).toBe("159.0");
  });

  it("keeps two pins on disk after a second move, not three", async () => {
    await check();
    await update(B);
    channels["nixos-26.05"] = C;
    await check();
    mockSpawn.mockClear();
    expect((await update(C)).state).toBe("done");
    expect(generations("profile")).toEqual([2, 3]);
    expect((await updates.status()).previous).toEqual(B);
    expect(readdirSync(join(m.paths.cacheDir, "pins")).sort()).toEqual([B.commit, C.commit].sort());
    expect(
      readdirSync(m.paths.cacheDir)
        .filter((f) => f.startsWith("index-"))
        .sort(),
    ).toEqual([`index-${B.commit}.json`, `index-${C.commit}.json`].sort());
  });

  it("moves Xwayland with the apps, and back", async () => {
    mkdirSync(join(m.root, "store-imbatranim-xwayland-1", "bin"), {
      recursive: true,
    });
    writeFileSync(join(m.root, "store-imbatranim-xwayland-1", "bin", "Xwayland"), "");
    symlinkSync(join(m.root, "store-imbatranim-xwayland-1"), join(m.profiles, "imbatranim-xwayland-1-link"));
    symlinkSync("imbatranim-xwayland-1-link", join(m.profiles, "imbatranim-xwayland"));
    await check();
    await update(B);
    expect(commands()).toContain("nix profile upgrade --profile <root>/state/profiles/imbatranim-xwayland --all");
    expect(generationOf("imbatranim-xwayland")).toBe(2);
    mockSpawn.mockClear();
    await updates.goBack(SESSION);
    await settled();
    expect(commands()).toContain("nix profile rollback --profile <root>/state/profiles/imbatranim-xwayland --to 1");
    expect(generationOf("imbatranim-xwayland")).toBe(1);
  });

  it("puts the pin and the apps back when the rebuild fails", async () => {
    await check();
    failing = /profile upgrade/;
    const job = await update(B);
    expect(job.state).toBe("failed");
    expect(commands()).toEqual([
      `nix registry add nixpkgs github:NixOS/nixpkgs/${B.commit}`,
      "nix profile upgrade firefox xterm",
      "nix registry remove nixpkgs",
    ]);
    expect(registry).toBeNull();
    const status = await updates.status();
    expect(status.current).toEqual({ ...A, fromImage: true });
    expect(status.previous).toBeNull();
    expect(status.update?.snapshot).toBe(B.snapshot);
  });

  it("moves only to what the last check offered, and only from a live tab", async () => {
    await expect(updates.move("update", B.commit, SESSION)).rejects.toThrow(/no longer on offer/);
    await check();
    await expect(updates.move("update", C.commit, SESSION)).rejects.toThrow(/no longer on offer/);
    await expect(updates.move("update", B.commit, "zzzzzzzzzzzzzzzz")).rejects.toThrow(/session/);
    await expect(updates.goBack(SESSION)).rejects.toThrow(/no earlier release/);
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it("forgets Go back once Free space deleted its generation", async () => {
    await check();
    await update(B);
    unlinkSync(join(m.profiles, "profile-1-link"));
    expect((await updates.status()).previous).toBeNull();
    await expect(updates.goBack(SESSION)).rejects.toThrow(/no earlier release/);
  });

  it("offers a rebuild onto a newer image's pin, from the installed versions, and runs it moving nothing", async () => {
    await check();
    await imageOn(U);
    const pinsBefore = pinsFile();
    let status = await updates.status();
    expect(status.current).toEqual({ ...U, fromImage: true });
    expect(status.update).toBeNull();
    expect(status.rebuild).toEqual({
      ...U,
      changes: [
        { name: "firefox", from: "159.0", to: "160.0" },
        { name: "xterm", from: "410", to: "412" },
      ],
      missing: [],
      rebuilt: 0,
    });
    await updates.rebuild(U.commit, SESSION);
    const job = await settled();
    expect(job).toMatchObject({ action: "rebuild", target: U.snapshot, state: "done", error: null });
    expect(commands()).toEqual(["nix profile upgrade firefox xterm", "nix store gc"]);
    expect(registry).toBeNull();
    expect(pinsFile()).toBe(pinsBefore);
    expect(generations("profile")).toEqual([2]);
    status = await updates.status();
    expect(status.rebuild).toBeNull();
    expect(status.current).toEqual({ ...U, fromImage: true });
    expect((await apps.installed()).map((a) => `${a.name} ${a.version}`)).toEqual(["firefox 160.0", "xterm 412"]);
  });

  it("offers no rebuild while every app is on the current pin, and runs one only for that pin", async () => {
    expect((await updates.status()).rebuild).toBeNull();
    await expect(updates.rebuild(A.commit, SESSION)).rejects.toThrow(/no longer on offer/);
    await imageOn(U);
    await expect(updates.rebuild(A.commit, SESSION)).rejects.toThrow(/no longer on offer/);
    await expect(updates.rebuild(U.commit, "zzzzzzzzzzzzzzzz")).rejects.toThrow(/session/);
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it("lists only the apps built on another commit, and rebuilds them all", async () => {
    profileAt[1] = {
      firefox: { commit: A.commit, version: "159.0" },
      xterm: { commit: OLD, version: "409" },
    };
    expect((await updates.status()).rebuild).toEqual({
      ...A,
      changes: [{ name: "xterm", from: "409", to: "410" }],
      missing: [],
      rebuilt: 0,
    });
    await updates.rebuild(A.commit, SESSION);
    expect((await settled()).state).toBe("done");
    expect(commands()).toEqual(["nix profile upgrade firefox xterm", "nix store gc"]);
    expect((await updates.status()).rebuild).toBeNull();
  });

  it("offers nothing for an app on another commit the list doesn't have, or one whose commit is unknown", async () => {
    profileAt[1] = {
      firefox: { commit: A.commit, version: "159.0" },
      oldtool: { commit: OLD, version: "1.0" },
      xterm: { commit: null, version: "409" },
    };
    expect((await updates.status()).rebuild).toBeNull();
    profileAt[1].xterm = { commit: OLD, version: "409" };
    expect((await updates.status()).rebuild).toEqual({
      ...A,
      changes: [{ name: "xterm", from: "409", to: "410" }],
      missing: ["oldtool"],
      rebuilt: 0,
    });
  });

  it("deletes the previous pin's generation when it rebuilds onto an image newer than that pin", async () => {
    await check();
    await update(B);
    await updates.goBack(SESSION);
    await settled();
    await imageOn(C);
    const pinsBefore = pinsFile();
    expect((await updates.status()).previous).toBeNull();
    expect((await updates.status()).rebuild?.changes).toEqual([
      { name: "firefox", from: "159.0", to: "159.0.2" },
      { name: "xterm", from: "410", to: "411" },
    ]);
    mockSpawn.mockClear();
    await updates.rebuild(C.commit, SESSION);
    expect((await settled()).state).toBe("done");
    expect(commands()).toEqual(["nix profile upgrade firefox xterm", "nix store gc"]);
    expect(generations("profile")).toEqual([3]);
    expect(pinsFile()).toBe(pinsBefore);
  });

  it("keeps the generation Go back returns to when it rebuilds and Go back can still use it", async () => {
    await check();
    await update(B);
    profileAt[2] = { ...profileAt[2], xterm: { commit: OLD, version: "409" } };
    expect((await updates.status()).previous).toEqual(A);
    expect((await updates.status()).rebuild?.changes).toEqual([{ name: "xterm", from: "409", to: "410" }]);
    mockSpawn.mockClear();
    await updates.rebuild(B.commit, SESSION);
    expect((await settled()).state).toBe("done");
    expect(commands()).toEqual(["nix profile upgrade firefox xterm", "nix store gc"]);
    expect(generations("profile")).toEqual([1, 3]);
    expect((await updates.status()).previous).toEqual(A);
  });

  it("counts Update and Upgrade from the installed versions, as the Rebuild does", async () => {
    channels["nixos-26.11"] = U;
    profileAt[1] = {
      firefox: { commit: A.commit, version: "159.0" },
      xterm: { commit: OLD, version: "409" },
    };
    await check();
    const status = await updates.status();
    expect(status.update).toEqual({
      ...B,
      changes: [
        { name: "firefox", from: "159.0", to: "159.0.1" },
        { name: "xterm", from: "409", to: "410" },
      ],
      missing: [],
      rebuilt: 0,
    });
    expect(status.upgrade?.changes).toEqual([
      { name: "firefox", from: "159.0", to: "160.0" },
      { name: "xterm", from: "409", to: "412" },
    ]);
    expect(status.rebuild?.changes).toEqual([{ name: "xterm", from: "409", to: "410" }]);
  });

  it("puts the apps back, and leaves the registry alone, when a rebuild fails", async () => {
    mkdirSync(join(m.root, "store-imbatranim-xwayland-1", "bin"), { recursive: true });
    writeFileSync(join(m.root, "store-imbatranim-xwayland-1", "bin", "Xwayland"), "");
    symlinkSync(join(m.root, "store-imbatranim-xwayland-1"), join(m.profiles, "imbatranim-xwayland-1-link"));
    symlinkSync("imbatranim-xwayland-1-link", join(m.profiles, "imbatranim-xwayland"));
    await imageOn(U);
    failing = /imbatranim-xwayland --all/;
    await updates.rebuild(U.commit, SESSION);
    expect((await settled()).state).toBe("failed");
    expect(commands()).toEqual([
      "nix profile upgrade firefox xterm",
      "nix profile upgrade --profile <root>/state/profiles/imbatranim-xwayland --all",
      "nix profile rollback --profile <root>/state/profile --to 1",
    ]);
    expect(generationOf("profile")).toBe(1);
    expect((await updates.status()).rebuild?.snapshot).toBe(U.snapshot);
  });

  it("offers a found release the desktop has since reached as the Update, and moves to it", async () => {
    channels["nixos-26.11"] = U;
    await check();
    await imageOn(V);
    let status = await updates.status();
    expect(status.current).toEqual({ ...V, fromImage: true });
    expect(status.update).toEqual({
      ...U,
      changes: [
        { name: "firefox", from: "159.0", to: "160.0" },
        { name: "xterm", from: "410", to: "412" },
      ],
      missing: [],
      rebuilt: 0,
    });
    expect(status.upgrade).toBeNull();
    expect((await update(U)).state).toBe("done");
    expect(registry).toBe(`github:NixOS/nixpkgs/${U.commit}`);
    status = await updates.status();
    expect(status.current).toEqual({ ...U, fromImage: false });
    expect(status.update).toBeNull();
    expect(status.upgrade).toBeNull();
    expect(status.rebuild).toBeNull();
  });

  it("offers the newer of a stored Update and a reached Upgrade", async () => {
    await imageOn(V);
    for (const pin of [U, X, W]) {
      mkdirSync(join(m.paths.cacheDir, "pins", pin.commit), { recursive: true });
      writeFileSync(join(m.paths.cacheDir, "pins", pin.commit, "packages.json.br"), LISTS[pin.commit]);
    }
    const stored = (update: Pin) =>
      writeFileSync(
        join(m.paths.cacheDir, "pins.json"),
        JSON.stringify({ current: null, previous: null, checkedAt: 1, update, upgrade: U }),
      );
    stored(W);
    let status = await updates.status();
    expect([status.update?.snapshot, status.upgrade]).toEqual([W.snapshot, null]);
    stored(X);
    status = await updates.status();
    expect([status.update?.snapshot, status.upgrade]).toEqual([U.snapshot, null]);
  });

  it("lets an image with a newer pin win over the moved one", async () => {
    await check();
    await update(B);
    writeFileSync(
      m.paths.pinFile,
      `NIXPKGS_RELEASE=${C.release}\nNIXPKGS_SNAPSHOT=${C.snapshot}\nNIXPKGS_COMMIT=${C.commit}\n`,
    );
    mockRun.mockClear();
    await updates.reconcile();
    expect(mockRun.mock.calls.map((c) => (c[1] as string[]).join(" "))).toContain("registry remove nixpkgs");
    const state = JSON.parse(readFileSync(join(m.paths.cacheDir, "pins.json"), "utf8")) as {
      current: unknown;
      previous: unknown;
    };
    expect(state.current).toBeNull();
    expect(state.previous).toBeNull();
  });
});
