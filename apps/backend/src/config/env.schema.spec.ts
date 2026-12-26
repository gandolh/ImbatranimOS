import { envSchema, ignoredEnvNotice } from "./env.schema";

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
