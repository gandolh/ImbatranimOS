import { lookup as dnsLookup } from "dns/promises";
import { isIP } from "net";
import ipaddr from "ipaddr.js";

export const ALLOWED_PORTS: ReadonlySet<number> = new Set([80, 443, 8080, 8443]);

export class EgressRefusedError extends Error {
  override readonly name = "EgressRefusedError";
}

export function isPublicAddress(address: string): boolean {
  let parsed: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    parsed = ipaddr.process(address);
  } catch {
    return false;
  }
  if (parsed.range() !== "unicast") return false;
  if (parsed.kind() === "ipv6") {
    const parts = (parsed as ipaddr.IPv6).parts;
    if (parts.slice(0, 6).every((p) => p === 0)) return false;
  }
  return true;
}

export interface ResolvedTarget {
  address: string;
  family: 4 | 6;
}

type Lookup = (host: string) => Promise<{ address: string; family: number }[]>;

const systemLookup: Lookup = (host) => dnsLookup(host, { all: true, verbatim: true });

export async function resolvePublicTarget(
  hostname: string,
  port: number,
  lookup: Lookup = systemLookup,
): Promise<ResolvedTarget> {
  if (!ALLOWED_PORTS.has(port)) {
    throw new EgressRefusedError(`port ${port} is not a web port`);
  }
  const host = hostname.trim().replace(/^\[(.*)\]$/, "$1");
  if (host === "") throw new EgressRefusedError("no destination");

  let answers: { address: string; family: number }[];
  if (isIP(host)) {
    answers = [{ address: host, family: isIP(host) }];
  } else {
    try {
      answers = await lookup(host);
    } catch {
      throw new EgressRefusedError(`${host} does not resolve`);
    }
  }
  if (answers.length === 0) {
    throw new EgressRefusedError(`${host} does not resolve`);
  }
  for (const answer of answers) {
    if (!isPublicAddress(answer.address)) {
      throw new EgressRefusedError(`${host} resolves to a non-public address`);
    }
  }
  const first = answers[0];
  return { address: first.address, family: first.family === 6 ? 6 : 4 };
}
