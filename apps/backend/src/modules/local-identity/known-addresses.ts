import ipaddr from "ipaddr.js";

/** How many addresses are remembered. */
const MOST_KNOWN = 100;

/** The count that all other addresses share. It reads like no address. */
const OTHERS = "others";

/**
 * What an address is counted as. One IPv6 connection has all addresses behind
 * its first 64 bits, so those count as one. An IPv4 address written as IPv6
 * (`::ffff:192.0.2.1`) counts as the IPv4 address it is.
 */
export function connectionOf(address: string): string {
  if (!ipaddr.isValid(address)) return address;
  const parsed = ipaddr.process(address);
  if (!(parsed instanceof ipaddr.IPv6)) return parsed.toString();
  const first64 = parsed.parts.slice(0, 4).map((part) => part.toString(16));
  return `${first64.join(":")}::/64`;
}

/**
 * The addresses that gave the right password. Tries from each of them have a
 * count of their own (`throttle.ts`), and all other addresses share one.
 *
 * In memory, like the counts: after a restart no address is known. A new
 * password and a restore begin the list again.
 */
export class KnownAddresses {
  /** The one whose last right password is the oldest comes first. */
  private readonly known = new Set<string>();

  /** The count that a try from this address goes to. */
  countFor(address: string): string {
    const connection = connectionOf(address);
    return this.known.has(connection) ? connection : OTHERS;
  }

  /** Only for an address that has just given the right password. */
  add(address: string): void {
    const connection = connectionOf(address);
    this.known.delete(connection);
    this.known.add(connection);
    for (const oldest of this.known) {
      if (this.known.size <= MOST_KNOWN) break;
      this.known.delete(oldest);
    }
  }

  forgetAll(): void {
    this.known.clear();
  }
}
