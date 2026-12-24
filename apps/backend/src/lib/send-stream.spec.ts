import { once } from "events";
import { createReadStream, mkdtempSync, readdirSync, readlinkSync, rmSync, writeFileSync, type ReadStream } from "fs";
import { createServer, get, IncomingMessage, ServerResponse, type Server } from "http";
import { connect, Socket, type AddressInfo } from "net";
import { tmpdir } from "os";
import { join } from "path";
import { Readable } from "stream";

import { sendStream } from "./send-stream";

/** More than the sockets' own buffers hold, so an answer nobody reads can't end by itself. */
const SIZE = 16 * 1024 * 1024;

const isOpen = (file: string) =>
  readdirSync("/proc/self/fd").some((fd) => {
    try {
      return readlinkSync(`/proc/self/fd/${fd}`) === file;
    } catch {
      return false;
    }
  });

async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 10));
}

describe("sendStream", () => {
  let folder: string;
  let file: string;
  let server: Server | undefined;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "send-stream-"));
    file = join(folder, "big");
    writeFileSync(file, Buffer.alloc(SIZE, "x"));
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  afterEach(() => {
    server?.closeAllConnections();
    server?.close();
  });

  /** A server that answers every request in this way, and its port. */
  async function serve(answer: (res: ServerResponse) => void): Promise<number> {
    server = createServer((_req, res) => answer(res)).listen(0, "127.0.0.1");
    await once(server, "listening");
    return (server.address() as AddressInfo).port;
  }
  /** A browser that has sent its request, and nothing more. */
  function browser(port: number) {
    const socket = connect(port, "127.0.0.1", () => socket.write("GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"));
    return socket;
  }

  it("sends all of the source and closes it", async () => {
    let source!: Readable;
    const port = await serve((res) => sendStream(res, (source = createReadStream(file))));
    const [res] = (await once(get({ host: "127.0.0.1", port, agent: false }), "response")) as [IncomingMessage];
    let length = 0;
    for await (const chunk of res) length += (chunk as Buffer).length;
    expect(length).toBe(SIZE);
    await until(() => source.closed);
    expect(isOpen(file)).toBe(false);
  });

  it("closes the source of a browser that left before the answer", async () => {
    let source: ReadStream | undefined;
    const port = await serve((res) =>
      res.once("close", () => {
        source = createReadStream(file);
        sendStream(res, source);
      }),
    );
    const socket = browser(port);
    server?.once("request", () => socket.destroy());
    await until(() => source?.closed === true);
    expect(source?.closed).toBe(true);
    expect(source?.bytesRead).toBe(0);
    expect(isOpen(file)).toBe(false);
  });

  it("closes the source of a browser that leaves after the first bytes", async () => {
    let source!: Readable;
    const port = await serve((res) => sendStream(res, (source = createReadStream(file))));
    const socket = browser(port);
    await once(socket, "data");
    expect(isOpen(file)).toBe(true);
    socket.destroy();
    await until(() => source.closed);
    expect(isOpen(file)).toBe(false);
  });

  it("ends the connection when the source fails, so half an answer isn't taken for a whole one", async () => {
    const port = await serve((res) =>
      sendStream(
        res,
        Readable.from(
          (function* () {
            yield "the first part";
            throw new Error("the disk is gone");
          })(),
        ),
      ),
    );
    const [res] = (await once(get({ host: "127.0.0.1", port, agent: false }), "response")) as [IncomingMessage];
    res.resume();
    await expect(once(res, "end")).rejects.toMatchObject({ code: "ECONNRESET" });
  });

  it("takes a file that can't be opened, for a browser that is there and for one that left", async () => {
    const missing = join(folder, "missing");
    const port = await serve((res) => sendStream(res, createReadStream(missing)));
    await expect(once(get({ host: "127.0.0.1", port, agent: false }), "response")).rejects.toMatchObject({
      code: "ECONNRESET",
    });

    // Nobody but sendStream listens for the error: one that nobody hears would fail this test, and end the server.
    const gone = new ServerResponse(new IncomingMessage(new Socket()));
    gone.destroy();
    const source = createReadStream(missing);
    sendStream(gone, source);
    await until(() => source.closed);
    expect(source.closed).toBe(true);
    expect(source.errored).toMatchObject({ code: "ENOENT" });
  });
});
