import type { ServerResponse } from "http";
import { pipeline, type Readable } from "stream";

/**
 * Sends a stream as the body of an answer, and closes it when the browser
 * leaves. The status and the headers are the caller's.
 *
 * The browser may be gone before the first byte. `pipeline` throws then, and
 * leaves the source open; `.pipe` leaves it open whenever the browser goes. A
 * source that fails ends the connection, so nobody takes half a file for a
 * whole one.
 */
export function sendStream(res: ServerResponse, source: Readable): void {
  // A file that can't be opened says so even after it was destroyed, and an error nobody hears ends the process.
  source.on("error", () => undefined);
  if (res.destroyed || res.closed) {
    source.destroy();
    return;
  }
  try {
    // Destroys both when either ends early.
    pipeline(source, res, () => undefined);
  } catch {
    source.destroy();
    res.destroy();
  }
}
