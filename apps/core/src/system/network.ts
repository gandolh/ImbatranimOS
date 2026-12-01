const g = globalThis;

export const network = Object.freeze({
  fetch: typeof g.fetch === "function" ? g.fetch.bind(g) : undefined,
  Request: g.Request,
  Response: g.Response,
  Headers: g.Headers,
  XMLHttpRequest: g.XMLHttpRequest as typeof XMLHttpRequest | undefined,
  WebSocket: g.WebSocket as typeof WebSocket | undefined,
  getRandomValues:
    typeof g.crypto?.getRandomValues === "function" ? g.crypto.getRandomValues.bind(g.crypto) : undefined,
});

/**
 * What axios's fetch adapter reads instead of the globals. One frozen object
 * for the page: axios caches its adapter per `fetch`/`Request`/`Response`
 * triple, so a new object per call would build a new adapter each time.
 */
export const NETWORK_ENV = Object.freeze({
  fetch: network.fetch,
  Request: network.Request,
  Response: network.Response,
});

const HEX = "0123456789abcdef";

/**
 * `bytes` random bytes as lowercase hex, from the captured generator. Built
 * with string indexing and `+` only, so no method an app could patch sees a
 * byte of it.
 */
export function randomHex(bytes: number): string {
  const getRandomValues = network.getRandomValues;
  if (!getRandomValues) throw new Error("This browser has no crypto.getRandomValues");
  const buf = new Uint8Array(bytes);
  getRandomValues(buf);
  let out = "";
  for (let i = 0; i < bytes; i++) {
    const b = buf[i];
    out = out + HEX[b >> 4] + HEX[b & 15];
  }
  return out;
}
