import { IGNORED_ENV_PREFIX } from "./config/env.schema";

const SECRET_NAMES = new Set(["SETUP_TOKEN"]);

export function childEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(env)) {
    if (SECRET_NAMES.has(name) || name.startsWith(IGNORED_ENV_PREFIX)) continue;
    out[name] = value;
  }
  return out;
}
