import { CustomSource } from "mediabunny";

/** Mediabunny keeps 64 MiB of a file by default. */
const CACHE_BYTES = 8 * 2 ** 20;
const TRIES = 4;
const FIRST_WAIT_MS = 500;

/** The file can't be read: the server is gone, or no longer gives it. */
export class Unread extends Error {}

/**
 * A file on the server, read in ranges that end. Mediabunny's own `UrlSource` asks for `bytes=N-` and hangs up when it has
 * enough; by then the server has written megabytes that nobody reads, on every request.
 */
export function fileInRanges(url: string): CustomSource {
  const closing = new AbortController();

  async function ask(start: number, end: number, tries = TRIES): Promise<Response> {
    let status: number | null = null;
    try {
      const res = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` }, signal: closing.signal });
      if (res.status === 206) return res;
      status = res.status;
    } catch {
      closing.signal.throwIfAborted();
    }
    const isFinal = status !== null && status < 500;
    if (isFinal || tries <= 1) throw new Unread(`bytes ${start} to ${end}: ${status ?? "no answer"}`);
    await new Promise((resolve) => setTimeout(resolve, FIRST_WAIT_MS * 2 ** (TRIES - tries)));
    return ask(start, end, tries - 1);
  }

  return new CustomSource({
    getSize: async () => {
      const res = await ask(0, 1);
      return Number(/\/(\d+)$/.exec(res.headers.get("Content-Range") ?? "")?.[1]);
    },
    read: async (start, end) => new Uint8Array(await (await ask(start, end)).arrayBuffer()),
    dispose: () => closing.abort(),
    maxCacheSize: CACHE_BYTES,
    prefetchProfile: "network",
  });
}
