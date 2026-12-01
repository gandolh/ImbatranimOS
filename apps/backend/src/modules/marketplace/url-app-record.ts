import { posix } from "path";
import { z } from "zod";

import { isInnerPath, type Descriptor } from "./catalog";
import type { InstalledRow } from "./marketplace.service";
import { parseNativeManifest } from "./native-manifest";
import { deriveAppId, type AppSource } from "./source-url";

export const BUILD_ID = /^[0-9a-f]{12}-[0-9a-f]{8}$/;
const URL_APP_ID = /^x-[0-9a-f]{12}$/;
const COMMIT = /^[0-9a-f]{40}$/;

const subdirSchema = z
  .string()
  .min(1)
  .max(2000)
  .refine(isInnerPath)
  .refine((p) => !p.split("/").some((s) => s === "" || s === "."));

const sourceSchema = z
  .object({
    url: z.string().min(1),
    repo: z.string().min(1),
    ref: z.string().min(1).nullable(),
    commit: z.string().regex(COMMIT),
    subdir: subdirSchema.nullable(),
  })
  .strict();

export interface UrlTrust {
  by: "verified" | "owner";
  at: number;
}

const trustSchema = z.strictObject({
  by: z.enum(["verified", "owner"]),
  at: z.number().int().nonnegative(),
});

const nativeSourceSchema = sourceSchema.extend({ trust: trustSchema }).strict();

function storedRoot(subdir: string | null): string {
  if (!subdir) return "";
  const root = posix.normalize(subdir);
  return root === "." ? "" : root;
}

function json(text: unknown): unknown {
  if (typeof text !== "string") return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export function retiredUrlApp(row: InstalledRow): {
  name: string;
  source: AppSource | null;
} {
  const manifest = json(row.manifest);
  const named = manifest && typeof manifest === "object" ? (manifest as Record<string, unknown>).name : undefined;
  const name = typeof named === "string" && named.trim() !== "" ? named.trim().slice(0, 60) : String(row.id);
  const source = sourceSchema.safeParse(json(row.source));
  return {
    name,
    source: source.success && deriveAppId(source.data.repo, source.data.subdir) === row.id ? source.data : null,
  };
}

export type NativeUrlRecord =
  | {
      ok: true;
      descriptor: Descriptor;
      source: AppSource;
      trust: UrlTrust;
      manifest: unknown;
    }
  | { ok: false; damaged: string };

export function readNativeUrlRow(row: InstalledRow, options: { allowLocalRepos: boolean }): NativeUrlRecord {
  const damaged = (what: string): NativeUrlRecord => ({
    ok: false,
    damaged: what,
  });
  if (row.runtime !== "native" || !URL_APP_ID.test(String(row.id))) {
    return damaged("id");
  }
  const stored = nativeSourceSchema.safeParse(json(row.source));
  if (!stored.success || deriveAppId(stored.data.repo, stored.data.subdir) !== row.id) {
    return damaged("source");
  }
  const { trust, ...source } = stored.data;
  if (row.ref !== source.commit) return damaged("commit");
  if (
    typeof row.build_id !== "string" ||
    !BUILD_ID.test(row.build_id) ||
    !row.build_id.startsWith(source.commit.slice(0, 12))
  ) {
    return damaged("build id");
  }
  if (row.root !== storedRoot(source.subdir)) return damaged("folder");
  const manifest = json(row.manifest);
  const parsed = parseNativeManifest(manifest, source, options);
  if (!parsed.ok || parsed.descriptor.id !== row.id) {
    return damaged("manifest");
  }
  return { ok: true, descriptor: parsed.descriptor, source, trust, manifest };
}
