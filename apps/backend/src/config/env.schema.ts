import { isIP } from "net";
import { z } from "zod";

const envBool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? def : v === "true" || v === "1"));

/** One way to reach the machine: the desktop's origin there, and its Browser proxy's (null when the Browser is off there). */
export interface Address {
  desktop: string;
  proxy: string | null;
}

/** Why an EXTRA_ADDRESSES origin can't be used, or null when it can. */
function whyNotAnOrigin(text: string): string | null {
  if (!URL.canParse(text)) return "isn't an address";
  const url = new URL(text);
  if (url.protocol !== "https:") return "must start with https://";
  if (url.href !== `${url.origin}/`) return "takes a name and a port, with nothing after them and no sign-in";
  if (/[^a-z0-9.:[\]_-]/.test(url.host)) return "takes one plain name, not a pattern";
  return null;
}

/** `https://<desktop>|https://<its Browser proxy>`, comma-separated; without the second part the Browser is off there. */
const extraAddresses = z
  .string()
  .optional()
  .transform((list, ctx): Address[] => {
    const entries = (list ?? "").split(",").flatMap((entry) => (entry.trim() ? [entry.split("|")] : []));
    return entries.flatMap((parts, index) => {
      const [desktop, proxy] = parts.map((part) => part.trim());
      const why =
        parts.length > 2
          ? "has more than one |"
          : (whyNotAnOrigin(desktop) ?? (proxy === undefined ? null : whyNotAnOrigin(proxy)));
      if (why) {
        ctx.addIssue({ code: "custom", message: `EXTRA_ADDRESSES, entry ${index + 1} ${why}.` });
        return [];
      }
      return [{ desktop: new URL(desktop).origin, proxy: proxy === undefined ? null : new URL(proxy).origin }];
    });
  });

/** The LISTEN_ADDRESS that means every address of the machine. */
const EVERY_ADDRESS = "*";

export const envSchema = z
  .object({
    PORT: z.coerce.number().default(3001),
    // Which of the machine's addresses the desktop's port and the Browser proxy's answer on.
    LISTEN_ADDRESS: z
      .string()
      .optional()
      .transform((address) => address?.trim() || "127.0.0.1")
      .refine((address) => address === EVERY_ADDRESS || isIP(address) !== 0, {
        message: "LISTEN_ADDRESS takes one IP address of this machine, or * for all of them.",
      }),
    FRONTEND_URL: z.string().url().default("http://localhost:5173"),
    DB_PATH: z.string().default("../../data/db.sqlite"),
    NOTES_DIR: z.string().default("../../data/notes"),
    CONFIGS_DIR: z.string().default("../../data/configs"),
    STATIC_ROOT: z.string().optional(),
    SETUP_TOKEN: z.string().min(1).optional(),

    BROWSER_PROXY_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    BROWSER_PROXY_ORIGIN: z.string().url().optional(),
    EXTRA_ADDRESSES: extraAddresses,

    MARKETPLACE_DIR: z.string().default("../../marketplace"),
    MARKETPLACE_ALLOW_LOCAL_REPOS: envBool(false),

    // How long a desktop waits for a tab. A timer in Node holds at most 596 hours.
    DESKTOP_KEEP_HOURS: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().min(0).max(500).default(24)),

    WAYLAND_HOST_BIN: z.string().default("/usr/local/bin/imbatranim-wayland-host"),
    WAYLAND_HOST_ENCODING: z.enum(["webp", "deflate"]).default("webp"),

    TRUST_PROXY: envBool(false),
  })
  .superRefine((env, ctx) => {
    if (env.BROWSER_PROXY_ORIGIN && env.BROWSER_PROXY_PORT === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BROWSER_PROXY_ORIGIN"],
        message: "BROWSER_PROXY_ORIGIN needs BROWSER_PROXY_PORT as well.",
      });
    }
    const proxy = browserProxyOriginOf(env);
    if (proxy && proxy === new URL(env.FRONTEND_URL).origin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BROWSER_PROXY_ORIGIN"],
        message:
          "The Browser's proxy origin must differ from the desktop's (FRONTEND_URL): proxied pages would otherwise run with the desktop's rights.",
      });
    }
    const refuse = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["EXTRA_ADDRESSES"], message });
    const taken = new Set([env.FRONTEND_URL, ...(proxy ? [proxy] : [])].map((origin) => new URL(origin).host));
    for (const address of env.EXTRA_ADDRESSES) {
      if (address.proxy && env.BROWSER_PROXY_PORT === undefined) {
        refuse("A Browser proxy in EXTRA_ADDRESSES needs BROWSER_PROXY_PORT as well.");
      }
      for (const origin of [address.desktop, address.proxy]) {
        if (origin === null) continue;
        const { host } = new URL(origin);
        if (taken.has(host)) {
          refuse(
            `EXTRA_ADDRESSES names ${host}, which another address already has. Every desktop and every Browser proxy needs an address of its own: proxied pages would otherwise run with a desktop's rights.`,
          );
        }
        taken.add(host);
      }
    }
  });

/** The host a server listens on. Undefined is Node's own way to say every address: IPv6 and IPv4, or IPv4 alone. */
export function listenHostOf(address: string): string | undefined {
  return address === EVERY_ADDRESS ? undefined : address;
}

/**
 * The origin proxied pages run on, or null when the Browser is off: the
 * explicit BROWSER_PROXY_ORIGIN, else FRONTEND_URL's scheme and host on
 * BROWSER_PROXY_PORT.
 */
export function browserProxyOriginOf(env: {
  FRONTEND_URL: string;
  BROWSER_PROXY_PORT?: number;
  BROWSER_PROXY_ORIGIN?: string;
}): string | null {
  if (env.BROWSER_PROXY_PORT === undefined) return null;
  if (env.BROWSER_PROXY_ORIGIN) return new URL(env.BROWSER_PROXY_ORIGIN).origin;
  const frontend = new URL(env.FRONTEND_URL);
  return `${frontend.protocol}//${frontend.hostname}:${env.BROWSER_PROXY_PORT}`;
}

/**
 * The extra address whose desktop, or whose Browser proxy, a request's `Host`
 * names. Undefined for the main address and for a host nobody listed: both get
 * the main address's answers.
 */
export function extraAddressAt(
  extra: readonly Address[],
  part: keyof Address,
  host: string | undefined,
): Address | undefined {
  const asked = host?.toLowerCase().replace(/:443$/, "");
  return extra.find((address) => {
    const origin = address[part];
    return origin !== null && new URL(origin).host === asked;
  });
}

/**
 * Variables a deploy from before the move off Ward still sets, which nothing reads.
 *
 * The estate's identity service once signed people in here through three
 * `WARD_*` variables. An old `.env` that still holds them must not fail
 * silently, so the boot names them once (`main.ts`). `child-env.ts` still keeps
 * them out of child processes, since one of them was a key.
 */
export const IGNORED_ENV_PREFIX = "WARD_";

/** The boot's one line about ignored variables, or null when there are none. */
export function ignoredEnvNotice(env: NodeJS.ProcessEnv): string | null {
  const names = Object.keys(env)
    .filter((name) => name.startsWith(IGNORED_ENV_PREFIX))
    .sort();
  if (names.length === 0) return null;
  return `Ignoring ${names.join(", ")}: this machine signs people in itself (brief 157). Remove them from the environment.`;
}

export type Env = z.infer<typeof envSchema>;
