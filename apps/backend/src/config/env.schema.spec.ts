import { envSchema, ignoredEnvNotice, listenHostOf } from "./env.schema";

describe("ignoredEnvNotice", () => {
  it("is null when no WARD_* variable is set", () => {
    expect(ignoredEnvNotice({ PATH: "/usr/bin", SETUP_TOKEN: "t" })).toBeNull();
  });

  it("names every WARD_* variable in one line", () => {
    const notice = ignoredEnvNotice({
      WARD_APP_KEY: "k",
      WARD_PUBLIC_ORIGIN: "https://estate.example",
      PATH: "/usr/bin",
    });
    expect(notice).toContain("WARD_APP_KEY, WARD_PUBLIC_ORIGIN");
    expect(notice).not.toContain("PATH");
    expect(notice).not.toContain("\n");
  });

  it("does not stop the schema from parsing an old environment", () => {
    const parsed = envSchema.safeParse({
      WARD_PUBLIC_ORIGIN: "https://estate.example",
      WARD_APP_KEY: "k",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("EXTRA_ADDRESSES", () => {
  const read = (EXTRA_ADDRESSES: string | undefined, rest: Record<string, string> = {}) =>
    envSchema.safeParse({
      FRONTEND_URL: "https://os.example.com",
      BROWSER_PROXY_PORT: "8081",
      BROWSER_PROXY_ORIGIN: "https://web.example.com",
      ...rest,
      EXTRA_ADDRESSES,
    });
  const refusal = (value: string, rest?: Record<string, string>) => {
    const result = read(value, rest);
    return result.success ? null : result.error.issues.map((issue) => issue.message).join("\n");
  };

  it("is an empty list when it is unset or empty", () => {
    expect(read(undefined).data?.EXTRA_ADDRESSES).toEqual([]);
    expect(read("").data?.EXTRA_ADDRESSES).toEqual([]);
    expect(read(" , ").data?.EXTRA_ADDRESSES).toEqual([]);
  });

  it("reads each entry's desktop and, after a |, its Browser proxy", () => {
    const list = "https://desk.example.ts.net|https://desk.example.ts.net:8443, https://Quiet.example.net:443/";
    expect(read(list).data?.EXTRA_ADDRESSES).toEqual([
      { desktop: "https://desk.example.ts.net", proxy: "https://desk.example.ts.net:8443" },
      { desktop: "https://quiet.example.net", proxy: null },
    ]);
  });

  it("refuses an entry whose two origins are equal", () => {
    expect(refusal("https://desk.example.ts.net|https://desk.example.ts.net")).toMatch(/of its own/);
    expect(refusal("https://desk.example.ts.net|https://DESK.example.ts.net:443/")).toMatch(/of its own/);
  });

  it("refuses an origin that another address already has, on either side", () => {
    const desk = "https://desk.example.ts.net";
    expect(refusal(`${desk}|https://os.example.com`)).toMatch(/of its own/);
    expect(refusal(`${desk}|https://web.example.com`)).toMatch(/of its own/);
    expect(refusal("https://web.example.com")).toMatch(/of its own/);
    expect(refusal("https://os.example.com")).toMatch(/of its own/);
    expect(refusal(`${desk}|https://a.example.net,https://a.example.net`)).toMatch(/of its own/);
    expect(refusal(`${desk},${desk}|${desk}:8443`)).toMatch(/of its own/);
  });

  it("refuses an entry that isn't https", () => {
    expect(refusal("http://desk.example.ts.net")).toMatch(/entry 1 .*https/);
    expect(refusal("https://a.example.net,https://desk.example.ts.net|http://desk.example.ts.net:8443")).toMatch(
      /entry 2 .*https/,
    );
  });

  it("refuses an entry with anything after its name and port", () => {
    for (const tail of ["/desk", "/?a=1", "/#a"]) {
      expect(refusal(`https://desk.example.ts.net${tail}`)).toMatch(/entry 1 .*nothing after/);
      expect(refusal(`https://desk.example.ts.net|https://desk.example.ts.net:8443${tail}`)).toMatch(
        /entry 1 .*nothing after/,
      );
    }
  });

  it("refuses a pattern, a name that isn't one, and a third part", () => {
    expect(refusal("https://*.example.ts.net")).toMatch(/entry 1 /);
    expect(refusal("https://ana:secret@desk.example.ts.net")).toMatch(/entry 1 /);
    expect(refusal("https://ana:secret@desk.example.ts.net")).not.toContain("secret");
    expect(refusal("desk.example.ts.net")).toMatch(/entry 1 /);
    expect(refusal("https://desk.example.ts.net|")).toMatch(/entry 1 /);
    expect(refusal("https://a.example.net|https://b.example.net|https://c.example.net")).toMatch(/entry 1 /);
  });

  it("refuses a Browser proxy while the Browser has no port", () => {
    const withoutPort = envSchema.safeParse({
      EXTRA_ADDRESSES: "https://desk.example.ts.net|https://desk.example.ts.net:8443",
    });
    expect(withoutPort.error?.issues.map((issue) => issue.message).join()).toContain("BROWSER_PROXY_PORT");
    expect(envSchema.safeParse({ EXTRA_ADDRESSES: "https://desk.example.ts.net" }).success).toBe(true);
  });
});

describe("DESKTOP_KEEP_HOURS", () => {
  const hours = (value?: string) => {
    const parsed = envSchema.safeParse(value === undefined ? {} : { DESKTOP_KEEP_HOURS: value });
    return parsed.success ? parsed.data.DESKTOP_KEEP_HOURS : "refused";
  };

  it("is a day when it is unset or empty, and 0 only when it says 0", () => {
    expect([hours(), hours(""), hours("0"), hours("0.5"), hours("500")]).toEqual([24, 24, 0, 0.5, 500]);
  });

  it("refuses what no timer could hold, a negative number and a word", () => {
    expect([hours("501"), hours("-1"), hours("a day")]).toEqual(["refused", "refused", "refused"]);
  });
});

describe("LISTEN_ADDRESS", () => {
  const listensOn = (value?: string) => {
    const parsed = envSchema.safeParse(value === undefined ? {} : { LISTEN_ADDRESS: value });
    return parsed.success ? (listenHostOf(parsed.data.LISTEN_ADDRESS) ?? "every address") : "refused";
  };

  it("is this machine alone when it is unset or empty, and every address only when it says *", () => {
    expect([listensOn(), listensOn(""), listensOn(" "), listensOn("*")]).toEqual([
      "127.0.0.1",
      "127.0.0.1",
      "127.0.0.1",
      "every address",
    ]);
  });

  it("takes one address, and refuses a name, a list, a range and a port", () => {
    expect([listensOn("192.0.2.7"), listensOn("::1")]).toEqual(["192.0.2.7", "::1"]);
    expect(["localhost", "127.0.0.1,192.0.2.7", "192.0.2.0/24", "127.0.0.1:8080", "**"].map(listensOn)).toEqual(
      Array(5).fill("refused"),
    );
  });
});
