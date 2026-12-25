import { connectionOf, KnownAddresses } from "./known-addresses";

/** A made-up address for each number up to 255. */
const address = (n: number) => `198.51.100.${n}`;

describe("connectionOf", () => {
  it("counts two IPv6 addresses with the same first 64 bits as one", () => {
    expect(connectionOf("2001:db8:1:2::1")).toBe(connectionOf("2001:0DB8:0001:0002:ffff:eeee:dddd:cccc"));
    expect(connectionOf("2001:db8:1:2::1")).not.toBe(connectionOf("2001:db8:1:3::1"));
  });

  it("counts an IPv4 address written as IPv6 as the IPv4 address", () => {
    expect(connectionOf("::ffff:192.0.2.1")).toBe("192.0.2.1");
    expect(connectionOf("::ffff:c000:201")).toBe("192.0.2.1");
    expect(connectionOf("::ffff:192.0.2.1")).not.toBe(connectionOf("::ffff:192.0.2.2"));
  });

  it("leaves what is no address as it is", () => {
    expect(connectionOf("unknown")).toBe("unknown");
  });
});

describe("KnownAddresses", () => {
  it("gives a known address a count of its own, and one to all others together", () => {
    const known = new KnownAddresses();
    const others = known.countFor(address(1));
    expect(known.countFor(address(2))).toBe(others);

    known.add(address(1));
    known.add("2001:db8:1:2::1");
    const counts = [address(1), "2001:db8:1:2::1", address(2)].map((from) => known.countFor(from));
    expect(new Set(counts).size).toBe(3);
    expect(counts[2]).toBe(others);
    expect(known.countFor(`::ffff:${address(1)}`)).toBe(counts[0]);
    expect(known.countFor("2001:db8:1:2:3:4:5:6")).toBe(counts[1]);
    expect(known.countFor("2001:db8:1:3::1")).toBe(others);
  });

  it("keeps 100, and lets the one go whose last right password is the oldest", () => {
    const known = new KnownAddresses();
    const others = known.countFor(address(0));
    const forgotten = () =>
      Array.from({ length: 103 }, (_, n) => n).filter((n) => known.countFor(address(n)) === others);
    for (let n = 0; n < 100; n++) known.add(address(n));
    expect(forgotten()).toEqual([100, 101, 102]);

    known.add(address(0));
    known.add(address(100));
    expect(forgotten()).toEqual([1, 101, 102]);
    known.add(address(101));
    expect(forgotten()).toEqual([1, 2, 102]);
  });

  it("knows nobody once it forgot them all, and learns again", () => {
    const known = new KnownAddresses();
    const others = known.countFor(address(1));
    known.add(address(1));
    known.add(address(2));
    known.forgetAll();
    expect([1, 2].map((n) => known.countFor(address(n)))).toEqual([others, others]);
    known.add(address(2));
    expect(known.countFor(address(2))).not.toBe(others);
  });
});
