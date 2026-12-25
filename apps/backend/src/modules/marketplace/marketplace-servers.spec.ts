import { ServiceUnavailableException } from "@nestjs/common";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "fs";
import { request } from "http";
import { createServer, type Server } from "net";
import { tmpdir } from "os";
import { join } from "path";

import { MarketplaceServers, type ServerSpec } from "./marketplace-servers.service";

/** While `busy` is set every port looks taken, which no spec can arrange for real across a thousand ports. */
const mockPorts = { busy: false };
jest.mock("net", (): typeof import("net") => {
  const actual = jest.requireActual<typeof import("net")>("net");
  const { EventEmitter } = jest.requireActual<typeof import("events")>("events");
  const taken = (): Server => {
    const server = new EventEmitter();
    return Object.assign(server, {
      listen: () => {
        queueMicrotask(() => server.emit("error", new Error("EADDRINUSE")));
        return server;
      },
    }) as unknown as Server;
  };
  return {
    ...actual,
    createServer: ((...args: unknown[]) =>
      mockPorts.busy ? taken() : (actual.createServer as (...a: unknown[]) => Server)(...args)) as never,
  };
});

function get(port: number, path: string): Promise<number> {
  return new Promise((resolve) => {
    const req = request({ host: "127.0.0.1", port, path }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", () => resolve(0));
    req.end();
  });
}

async function until(what: string, check: () => boolean, ms: number): Promise<void> {
  const end = performance.now() + ms;
  while (!check()) {
    if (performance.now() > end) throw new Error(`Waited ${ms} ms for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe("MarketplaceServers", () => {
  let dir: string;
  let servers: MarketplaceServers;

  const spec = (script: string): (() => ServerSpec) => {
    const file = join(dir, `s${Math.random().toString(36).slice(2)}.mjs`);
    writeFileSync(file, script);
    return () => ({
      command: ["node", file],
      cwd: dir,
      env: { PATH: process.env.PATH },
      health: "/health",
      portEnv: "APP_PORT",
    });
  };

  const httpServer = `import { createServer } from 'http';
createServer((req, res) => res.end(req.url === '/health' ? 'ok' : String(process.env.HOST)))
  .listen(Number(process.env.APP_PORT), process.env.HOST);`;

  /** A server that leaves a file named after its process id in its folder when it starts. */
  const counted = `import { writeFileSync } from 'fs';
import { createServer } from 'http';
writeFileSync('pid-' + process.pid, '');
createServer((req, res) => res.end('ok')).listen(Number(process.env.APP_PORT), process.env.HOST);`;
  const started = (): number[] =>
    readdirSync(dir)
      .filter((name) => name.startsWith("pid-"))
      .map((name) => Number(name.slice(4)));
  const alive = (pid: number): boolean => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "imb-servers-"));
    servers = new MarketplaceServers();
  });
  afterEach(async () => {
    mockPorts.busy = false;
    await servers.onModuleDestroy();
    // A server the service lost track of would outlive a failing run.
    for (const pid of started()) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        // It ended by itself.
      }
    }
    rmSync(dir, { recursive: true, force: true });
  });

  it("starts a server on a loopback port from the range and waits for its health", async () => {
    const { lease } = await servers.acquire("game", spec(httpServer));
    expect(lease).toMatch(/^[0-9a-f-]{36}$/);
    const port = servers.portFor("game")!;
    expect(port).toBeGreaterThanOrEqual(41000);
    expect(port).toBeLessThanOrEqual(41999);
    expect(await get(port, "/health")).toBe(200);
    expect(servers.status("game")).toEqual({ state: "up", port });
  });

  it("shares one server between leases and stops it when none is left", async () => {
    const s = spec(httpServer);
    const a = await servers.acquire("game", s);
    const b = await servers.acquire("game", s);
    const port = servers.portFor("game")!;
    servers.release("game", a.lease);
    servers.sweep();
    expect(servers.portFor("game")).toBe(port);
    servers.release("game", b.lease);
    servers.sweep();
    expect(servers.portFor("game")).toBeNull();
    await new Promise((r) => setTimeout(r, 300));
    expect(await get(port, "/health")).toBe(0);
  });

  it("starts one server for two windows that ask at the same moment", async () => {
    const s = spec(counted);
    const [a, b] = await Promise.all([servers.acquire("game", s), servers.acquire("game", s)]);
    const pids = started();
    expect(pids).toHaveLength(1);
    expect(a.lease).not.toBe(b.lease);
    servers.release("game", a.lease);
    servers.sweep();
    expect(servers.status("game").state).toBe("up");
    servers.release("game", b.lease);
    servers.sweep();
    expect(servers.status("game")).toEqual({ state: "stopped" });
    await until("the server's process to end", () => !alive(pids[0]), 2_000);
  });

  it("leaves no server behind when it is stopped while it starts", async () => {
    const asked = servers.acquire("game", spec(counted));
    const stopped = servers.stop("game");
    await expect(asked).rejects.toThrow(ServiceUnavailableException);
    await stopped;
    expect(servers.status("game")).toEqual({ state: "stopped" });
    await until("every process it started to end", () => started().every((pid) => !alive(pid)), 2_000);
  });

  describe("two apps that start in the same moment", () => {
    /** Answers with its name, so that a port tells whose server it is. */
    const named = (name: string) =>
      spec(`import { createServer } from 'http';
createServer((req, res) => res.end('${name}')).listen(Number(process.env.APP_PORT), process.env.HOST);`);
    const answer = async (id: string) => (await fetch(`http://127.0.0.1:${servers.portFor(id)}/`)).text();

    /** Both searches begin at port 41500, the second one `ticks` turns of the tick queue after the first. */
    const startBoth = async (ticks: number) => {
      const [game, tool] = [named("game"), named("tool")];
      const random = jest.spyOn(Math, "random").mockReturnValue(0.5);
      const first = servers.acquire("game", game);
      for (let i = 0; i < ticks; i++) await new Promise<void>((r) => process.nextTick(r));
      const both = await Promise.allSettled([first, servers.acquire("tool", tool)]);
      random.mockRestore();
      return both.map((r) => (r.status === "rejected" ? String(r.reason) : r.status));
    };

    it.each([0, 1, 2])("come up on two ports, %i ticks apart", async (ticks) => {
      expect(await startBoth(ticks)).toEqual(["fulfilled", "fulfilled"]);
      expect(servers.portFor("game")).not.toBe(servers.portFor("tool"));
      expect([await answer("game"), await answer("tool")]).toEqual(["game", "tool"]);
    });

    it.each([0, 1, 2])("go on past a port another program holds, %i ticks apart", async (ticks) => {
      const other = createServer();
      // An error means that some other program has the port already, which serves as well.
      await new Promise<void>((r) => other.once("error", () => r()).listen(41500, "127.0.0.1", r));
      try {
        expect(await startBoth(ticks)).toEqual(["fulfilled", "fulfilled"]);
        expect(new Set([41500, servers.portFor("game"), servers.portFor("tool")]).size).toBe(3);
        expect([await answer("game"), await answer("tool")]).toEqual(["game", "tool"]);
      } finally {
        await new Promise((r) => other.close(r));
      }
    });
  });

  it("gives both windows the error and keeps nothing when no port is free", async () => {
    mockPorts.busy = true;
    const s = spec(counted);
    const both = await Promise.allSettled([servers.acquire("game", s), servers.acquire("game", s)]);
    expect(
      both.map((r) =>
        r.status === "rejected" && r.reason instanceof ServiceUnavailableException ? r.reason.message : r,
      ),
    ).toEqual(["No free port for the app server", "No free port for the app server"]);
    expect(servers.status("game")).toEqual({ state: "stopped" });
    mockPorts.busy = false;
    await servers.acquire("game", s);
    expect(started()).toHaveLength(1);
  });

  it("lets a lease lapse when it is not renewed", async () => {
    await servers.acquire("game", spec(httpServer));
    servers.sweep(performance.now() + 10 * 60_000);
    expect(servers.status("game")).toEqual({ state: "stopped" });
  });

  describe("when the wall clock is set three minutes forward between any two looks at it", () => {
    beforeEach(() => {
      let wall = Date.now();
      jest.spyOn(Date, "now").mockImplementation(() => (wall += 3 * 60_000));
    });
    afterEach(() => jest.restoreAllMocks());

    it("waits for a server's health, and leaves the server of an open window running", async () => {
      await servers.acquire("game", spec(httpServer));
      servers.sweep();
      expect(servers.status("game").state).toBe("up");
    });

    it("lets a server that is told to stop finish its work", async () => {
      const saving = `import { writeFileSync } from 'fs';
import { createServer } from 'http';
process.on('SIGTERM', () => setTimeout(() => { writeFileSync('saved', ''); process.exit(0); }, 300));
createServer((req, res) => res.end('ok')).listen(Number(process.env.APP_PORT), process.env.HOST);`;
      await servers.acquire("game", spec(saving));
      await servers.stop("game");
      expect(readdirSync(dir)).toContain("saved");
    });

    it("gives up on a server that crashed five times in two minutes", async () => {
      const wait = setTimeout;
      jest
        .spyOn(global, "setTimeout")
        .mockImplementation(((run: () => void, ms: number) => wait(run, Math.min(ms, 5))) as typeof setTimeout);
      await expect(servers.acquire("game", spec("process.exit(1)"))).rejects.toThrow(/exited with 1/);
      await until("the service to give up", () => servers.status("game").state === "crashed", 15_000);
      expect(servers.status("game")).toMatchObject({ reason: expect.stringMatching(/^It crashed 5 times/) as string });
    }, 20_000);
  });

  it("keeps a server with an open socket even without a lease", async () => {
    const { lease } = await servers.acquire("game", spec(httpServer));
    servers.socketOpened("game");
    servers.release("game", lease);
    servers.sweep();
    expect(servers.portFor("game")).not.toBeNull();
    servers.socketClosed("game");
    servers.sweep();
    expect(servers.portFor("game")).toBeNull();
  });

  it("fails the lease cleanly when the server dies before it is ready", async () => {
    await expect(servers.acquire("game", spec('console.error("boom"); process.exit(2)'))).rejects.toThrow(
      /exited with 2 before it was ready/,
    );
    expect(servers.output("game")).toContain("boom");
  });

  it("restarts a crashed server", async () => {
    await servers.acquire(
      "game",
      spec(`import { createServer } from 'http';
createServer((req, res) => {
  if (req.url === '/crash') process.exit(1);
  res.end(req.url === '/health' ? 'ok' : String(process.pid));
}).listen(Number(process.env.APP_PORT), process.env.HOST);`),
    );
    const pid = async () => (await fetch(`http://127.0.0.1:${servers.portFor("game")}/pid`)).text();
    const first = await pid();
    await get(servers.portFor("game")!, "/crash");
    await until("the crash to be noticed", () => servers.status("game").state === "starting", 2_000);
    await until("the next server to answer", () => servers.portFor("game") !== null, 6_000);
    expect(await get(servers.portFor("game")!, "/health")).toBe(200);
    expect(await pid()).not.toBe(first);
  }, 10_000);
});
