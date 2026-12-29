import { CustomSource } from "mediabunny";

/** Mediabunny keeps 64 MiB of a file by default. */
const CACHE_BYTES = 8 * 2 ** 20;
const TRIES = 4;
const FIRST_WAIT_MS = 500;

/** The file can't be read: the server is gone, or no longer gives it. */
export class Unread extends Error {}

/** `range` is the answer's `Content-Range`. */
type Part = { bytes: Uint8Array; range: string };

/**
 * A file on the server, read in ranges that end. Mediabunny's own `UrlSource` asks for `bytes=N-` and hangs up when it has
 * enough; by then the server has written megabytes that nobody reads, on every request.
 */
export function fileInRanges(url: string): CustomSource {
  const closing = new AbortController();

  /** The body is read in here, so that a reply that was cut in the middle is asked for again like one that never came. */
  async function ask(start: number, end: number, tries = TRIES): Promise<Part> {
    let status: number | null = null;
    try {
      const res = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` }, signal: closing.signal });
      if (res.status === 206) {
        const part = { bytes: new Uint8Array(await res.arrayBuffer()), range: res.headers.get("Content-Range") ?? "" };
        if (!isCutShort(part)) return part;
      } else {
        status = res.status;
      }
    } catch {
      closing.signal.throwIfAborted();
    }
    const isFinal = status !== null && status < 500;
    if (isFinal || tries <= 1) throw new Unread(`bytes ${start} to ${end}: ${status ?? "no whole answer"}`);
    await new Promise((resolve) => setTimeout(resolve, FIRST_WAIT_MS * 2 ** (TRIES - tries)));
    return ask(start, end, tries - 1);
  }

  return new CustomSource({
    getSize: async () => {
      const { range } = await ask(0, 1);
      return Number(/\/(\d+)$/.exec(range)?.[1]);
    },
    read: async (start, end) => (await ask(start, end)).bytes,
    dispose: () => closing.abort(),
    maxCacheSize: CACHE_BYTES,
    prefetchProfile: "network",
  });
}

/** Some proxies end a reply that was cut without an error. */
function isCutShort({ bytes, range }: Part): boolean {
  const [, from, to] = /^bytes (\d+)-(\d+)\//.exec(range) ?? [];
  return bytes.byteLength < Number(to) - Number(from) + 1;
}
