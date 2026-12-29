import { spawn, type ChildProcess } from "child_process";
import { mkdtempSync, rmSync } from "fs";
import { connect, createServer, type AddressInfo } from "net";
import { networkInterfaces, tmpdir } from "os";
import { join } from "path";

const WITH_A_REAL_START_MS = 60_000;
const START_MS = 45_000;

/** This machine's own address on its network, where it has one. Nothing here asks another machine. */
const ON_THE_NETWORK = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter(({ family, internal }) => family === "IPv4" && !internal)
  .map(({ address }) => address);
/** Linux answers on all of 127.0.0.0/8, so a server that listens everywhere is found here on a machine with no network too. */
const OTHERS = ["127.0.0.2", ...ON_THE_NETWORK];

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

/** "answers", or why nothing took the connection. */
function knock(host: string, port: number): Promise<string> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    socket.once("connect", () => {
      socket.destroy();
      resolve("answers");
    });
    socket.once("error", (err: NodeJS.ErrnoException) => resolve(err.code ?? "failed"));
  });
}

describe("where the server listens", () => {
  let home: string;
  let server: ChildProcess | undefined;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "imb-listen-"));
  });

  afterEach(async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      const ended = new Promise((resolve) => server?.once("exit", resolve));
      server.kill("SIGKILL");
      await ended;
    }
    server = undefined;
    rmSync(home, { recursive: true, force: true });
  });

  /** Start the server as it is started on a machine, on two free ports. Answers with what it wrote when it ends early. */
  async function start(listenAddress: string | undefined): Promise<{ desktop: number; proxy: number; ended?: string }> {
    const [desktop, proxy] = [await freePort(), await freePort()];
    const { LISTEN_ADDRESS: _, ...env } = process.env;
    const child = spawn(process.execPath, ["-r", "ts-node/register/transpile-only", "src/main.ts"], {
      cwd: join(__dirname, ".."),
      env: {
        ...env,
        ...(listenAddress === undefined ? {} : { LISTEN_ADDRESS: listenAddress }),
        HOME: home,
        FILES_ROOT: home,
        DB_PATH: join(home, "db.sqlite"),
        NOTES_DIR: join(home, "notes"),
        CONFIGS_DIR: join(home, "configs"),
        MARKETPLACE_DIR: join(home, "marketplace"),
        FRONTEND_URL: `http://localhost:${desktop}`,
        PORT: String(desktop),
        BROWSER_PROXY_PORT: String(proxy),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    server = child;
    let said = "";
    child.stdout.on("data", (chunk: Buffer) => (said += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (said += chunk.toString()));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`the server did not start:\n${said}`)), START_MS);
      const settle = (ended?: string) => {
        clearTimeout(timer);
        resolve({ desktop, proxy, ended });
      };
      child.stdout.on("data", () => {
        if (said.includes("Nest application successfully started")) settle();
      });
      child.once("close", () => settle(said));
    });
  }

  it(
    "is this machine alone, for the desktop and the Browser proxy, when nothing says otherwise",
    async () => {
      const { desktop, proxy, ended } = await start(undefined);
      expect(ended).toBeUndefined();

      expect((await fetch(`http://127.0.0.1:${desktop}/health`)).status).toBe(200);
      expect((await fetch(`http://127.0.0.1:${proxy}/`)).status).toBe(404);

      for (const address of OTHERS) {
        expect([address, await knock(address, desktop)]).toEqual([address, "ECONNREFUSED"]);
        expect([address, await knock(address, proxy)]).toEqual([address, "ECONNREFUSED"]);
      }
    },
    WITH_A_REAL_START_MS,
  );

  it(
    "is the address LISTEN_ADDRESS names, and no other",
    async () => {
      const { desktop, proxy, ended } = await start("127.0.0.2");
      expect(ended).toBeUndefined();

      expect((await fetch(`http://127.0.0.2:${desktop}/health`)).status).toBe(200);
      expect((await fetch(`http://127.0.0.2:${proxy}/`)).status).toBe(404);

      for (const address of ["127.0.0.1", ...ON_THE_NETWORK]) {
        expect([address, await knock(address, desktop)]).toEqual([address, "ECONNREFUSED"]);
        expect([address, await knock(address, proxy)]).toEqual([address, "ECONNREFUSED"]);
      }
    },
    WITH_A_REAL_START_MS,
  );

  it(
    "stops the start when LISTEN_ADDRESS is a name, and says what it takes",
    async () => {
      const { ended } = await start("example.org");

      expect(ended).toContain("LISTEN_ADDRESS takes one IP address of this machine, or * for all of them.");
    },
    WITH_A_REAL_START_MS,
  );
});
