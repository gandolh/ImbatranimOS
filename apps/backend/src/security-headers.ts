import type { Request, Response, NextFunction } from "express";

function policy(browserProxyOrigin: string | null): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "connect-src 'self'",
    ...(browserProxyOrigin ? [`frame-src 'self' ${browserProxyOrigin}`] : []),
  ].join("; ");
}

export const EMBEDDER_POLICY: "require-corp" | "credentialless" = "require-corp";

export const FRAME_EMBEDDER_POLICY = "require-corp";

export const ISOLATION_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": EMBEDDER_POLICY,
} as const;

export function securityHeadersFor(browserProxyOrigin: string | null) {
  const csp = policy(browserProxyOrigin);
  return function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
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

export const securityHeaders = securityHeadersFor(null);
