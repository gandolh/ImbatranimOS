import type { Request, Response, NextFunction } from "express";

import { extraAddressAt, type Address } from "./config/env.schema";

function policy(browserProxyOrigin: string | null): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    // A film the Media Player rewraps is a Media Source, which has a blob address.
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "connect-src 'self'",
    ...(browserProxyOrigin ? [`frame-src 'self' ${browserProxyOrigin}`] : []),
  ].join("; ");
}

/**
 * The desktop's `Cross-Origin-Embedder-Policy`: the switch between the two
 * values that give cross-origin isolation.
 *
 * `require-corp` is the one every browser that isolates knows. Safari has no
 * `credentialless` and reads it as no policy, so with it an iPhone loses
 * threads (and nothing else). `credentialless` is the fallback if
 * `require-corp` blocks something on the page that headers can't fix: it
 * loads another origin's no-cors resources without cookies instead of
 * refusing them. Flipping this flips the deploy; Vite's dev server keeps a
 * copy in apps/core/vite.config.ts, which stops compiling until it matches.
 * Frames the desktop serves send `require-corp` whatever this says (see
 * {@link FRAME_EMBEDDER_POLICY}).
 */
export const EMBEDDER_POLICY: "require-corp" | "credentialless" = "require-corp";

/**
 * What a document the desktop frames sends: its Browser's proxy origin. A
 * frame inside an isolated page must send a
 * policy of its own, and `require-corp` is accepted under either value of
 * {@link EMBEDDER_POLICY} by every browser, where a `credentialless` frame
 * would be refused by Safari.
 */
export const FRAME_EMBEDDER_POLICY = "require-corp";

/**
 * The two headers that make the desktop cross-origin isolated
 * (`crossOriginIsolated` is true, SharedArrayBuffer exists). The embedder
 * policy asks little of the page: under the CSP above, everything it loads
 * is same-origin, and the frames it holds send headers of their own. Also
 * sent by Vite's dev server (apps/core/vite.config.ts), which serves the
 * desktop's page in development.
 */
export const ISOLATION_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": EMBEDDER_POLICY,
} as const;

/**
 * Minimal, dependency-free security headers applied to every response
 * (API JSON and the served static desktop alike). Registered via app.use()
 * in main.ts before the router.
 *
 * `browserProxyOrigin` is the Browser's proxy origin when it is on; the policy
 * then lets the desktop frame it. At one of `extraAddresses` the policy names
 * that address's proxy instead.
 */
export function securityHeadersFor(browserProxyOrigin: string | null, extraAddresses: readonly Address[] = []) {
  const mainCsp = policy(browserProxyOrigin);
  return function securityHeaders(req: Request, res: Response, next: NextFunction): void {
    const extra = extraAddressAt(extraAddresses, "desktop", req.headers.host);
    const csp = extra ? policy(extra.proxy) : mainCsp;
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", csp);
    for (const [name, value] of Object.entries(ISOLATION_HEADERS)) {
      res.setHeader(name, value);
    }
    next();
  };
}

/** The headers with the Browser off. */
export const securityHeaders = securityHeadersFor(null);
