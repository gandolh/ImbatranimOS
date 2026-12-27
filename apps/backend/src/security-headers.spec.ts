import type { NextFunction, Request, Response } from "express";

import { EMBEDDER_POLICY, FRAME_EMBEDDER_POLICY, securityHeaders, securityHeadersFor } from "./security-headers";

function headersOf(middleware: ReturnType<typeof securityHeadersFor>, host?: string): Record<string, string> {
  const set: Record<string, string> = {};
  const res = {
    setHeader: (name: string, value: string) => {
      set[name.toLowerCase()] = value;
    },
  } as unknown as Response;
  const next = jest.fn() as NextFunction;
  middleware({ headers: { host } } as Request, res, next);
  expect(next).toHaveBeenCalledTimes(1);
  return set;
}

const POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "connect-src 'self'",
];

describe("the desktop’s security headers", () => {
  it("lets scripts on the page compile WebAssembly, and changes no other directive", () => {
    expect(headersOf(securityHeaders)["content-security-policy"]).toBe(POLICY.join("; "));
    expect(headersOf(securityHeadersFor("http://localhost:3002"))["content-security-policy"]).toBe(
      [...POLICY, "frame-src 'self' http://localhost:3002"].join("; "),
    );
  });

  it("still refuses injected text as script: no unsafe-eval, no unsafe-inline", () => {
    const csp = headersOf(securityHeaders)["content-security-policy"];
    const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src "));
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });

  it("makes the desktop cross-origin isolated", () => {
    const headers = headersOf(securityHeaders);
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["cross-origin-embedder-policy"]).toBe(EMBEDDER_POLICY);
    expect(["require-corp", "credentialless"]).toContain(EMBEDDER_POLICY);
  });

  it("keeps the headers it set before", () => {
    const headers = headersOf(securityHeaders);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["strict-transport-security"]).toBeUndefined();
  });

  it("sends every host the same headers, whole, while the machine has one address", () => {
    const csp =
      "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; " +
      "img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; " +
      "script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
    const whole = {
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "content-security-policy": csp,
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-embedder-policy": "require-corp",
    };
    for (const host of [undefined, "localhost:8080", "desk.example.ts.net"]) {
      expect(headersOf(securityHeaders, host)).toEqual(whole);
      expect(headersOf(securityHeadersFor("https://web.example.com"), host)).toEqual({
        ...whole,
        "content-security-policy": `${csp}; frame-src 'self' https://web.example.com`,
      });
    }
  });

  it("lets the desktop frame the Browser's proxy of the address asked, and no other", () => {
    const middleware = securityHeadersFor("https://web.example.com", [
      { desktop: "https://desk.example.ts.net", proxy: "https://desk.example.ts.net:8443" },
      { desktop: "https://quiet.example.net", proxy: null },
    ]);
    const frames = (host?: string) => {
      const directives = headersOf(middleware, host)["content-security-policy"].split("; ");
      return directives.find((directive) => directive.startsWith("frame-src "));
    };
    expect(frames("os.example.com")).toBe("frame-src 'self' https://web.example.com");
    expect(frames("desk.example.ts.net")).toBe("frame-src 'self' https://desk.example.ts.net:8443");
    expect(frames("quiet.example.net")).toBeUndefined();
    expect(frames("other.example.org")).toBe("frame-src 'self' https://web.example.com");
    expect(frames(undefined)).toBe("frame-src 'self' https://web.example.com");
  });

  it("gives the frames it serves the policy every browser accepts under either value", () => {
    expect(FRAME_EMBEDDER_POLICY).toBe("require-corp");
  });
});
