import { descriptorSchema, type Descriptor } from "./catalog";
import { MANIFEST_FILE } from "./manifest-file";
import { deriveAppId } from "./source-url";

export const NATIVE_MANIFEST_VERSION = 2;

const DERIVED_KEYS = ["id", "source", "runtime"] as const;

const PLACEHOLDER_ID = "url-app";

const MAX_APP_ID = 40;

export interface NativeSource {
  repo: string;
  commit: string;
  subdir: string | null;
}

export type NativeManifestResult = { ok: true; descriptor: Descriptor } | { ok: false; problem: string };

export function urlAppIds(derived: string, local: string[], suite: boolean) {
  return suite ? local.map((id) => `${derived}-${id}`) : [derived];
}

export function parseNativeManifest(
  raw: unknown,
  source: NativeSource,
  options: { allowLocalRepos: boolean },
): NativeManifestResult {
  const fail = (where: string, message: string): NativeManifestResult => ({
    ok: false,
    problem: `${MANIFEST_FILE}: ${where ? `${where}: ` : ""}${message}`,
  });
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fail("", "must be a JSON object");
  }
  const { schemaVersion, ...fields } = raw as Record<string, unknown>;
  if (schemaVersion !== NATIVE_MANIFEST_VERSION) {
    return fail("schemaVersion", `must be ${NATIVE_MANIFEST_VERSION}`);
  }
  for (const key of DERIVED_KEYS) {
    if (key in fields) {
      return fail(key, `an app from a URL does not set its ${key}: the OS derives it`);
    }
  }
  const build = fields.build as Record<string, unknown> | undefined;
  const suite = !!build && typeof build === "object" && build.output !== undefined;
  const parsed = descriptorSchema(options).safeParse({
    ...fields,
    schemaVersion: suite ? 2 : 1,
    id: PLACEHOLDER_ID,
    source: { repo: source.repo, ref: source.commit },
    runtime: "native",
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(issue.path.join("."), issue.message);
  }
  const d = parsed.data;
  const derived = deriveAppId(source.repo, source.subdir);
  const ids = urlAppIds(
    derived,
    d.apps.map((a) => a.id),
    suite,
  );
  const tooLong = ids.findIndex((id) => id.length > MAX_APP_ID);
  if (tooLong >= 0) {
    return fail(`apps.${tooLong}.id`, `at most ${MAX_APP_ID - derived.length - 1} characters in an app from a URL`);
  }
  return {
    ok: true,
    descriptor: {
      ...d,
      id: derived,
      source: {
        repo: source.repo,
        ref: source.commit,
        ...(source.subdir ? { subdir: source.subdir } : {}),
      },
      apps: d.apps.map((a, i) => ({ ...a, id: ids[i] })),
    },
  };
}
