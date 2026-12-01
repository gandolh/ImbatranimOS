import { z } from "zod";

const envBool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? def : v === "true" || v === "1"));

export const envSchema = z
  .object({
    PORT: z.coerce.number().default(3001),
    FRONTEND_URL: z.string().url().default("http://localhost:5173"),
    DB_PATH: z.string().default("../../data/db.sqlite"),
    NOTES_DIR: z.string().default("../../data/notes"),
    CONFIGS_DIR: z.string().default("../../data/configs"),
    STATIC_ROOT: z.string().optional(),
    SETUP_TOKEN: z.string().min(1).optional(),

    BROWSER_PROXY_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    BROWSER_PROXY_ORIGIN: z.string().url().optional(),

    MARKETPLACE_DIR: z.string().default("../../marketplace"),
    MARKETPLACE_ALLOW_LOCAL_REPOS: envBool(false),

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
  });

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

export const IGNORED_ENV_PREFIX = "WARD_";

export function ignoredEnvNotice(env: NodeJS.ProcessEnv): string | null {
  const names = Object.keys(env)
    .filter((name) => name.startsWith(IGNORED_ENV_PREFIX))
    .sort();
  if (names.length === 0) return null;
  return `Ignoring ${names.join(", ")}: this machine signs people in itself (brief 157). Remove them from the environment.`;
}

export type Env = z.infer<typeof envSchema>;
