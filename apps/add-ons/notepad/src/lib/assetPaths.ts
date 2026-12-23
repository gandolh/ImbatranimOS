export function dirOf(path: string): string {
  const at = path.lastIndexOf("/");
  return at === -1 ? "" : path.slice(0, at);
}

export function isRemote(src: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith("//");
}

/** `link` with its escapes read, or as it stands when it holds one that can't be. */
function decoded(link: string): string {
  try {
    return decodeURIComponent(link);
  } catch {
    return link;
  }
}

export function resolveRelative(docDir: string, src: string): string | null {
  if (src === "" || src.startsWith("#") || isRemote(src)) return null;
  const raw = decoded(src.split("#")[0].split("?")[0]);
  const base = raw.startsWith("/") ? "" : docDir;
  const parts = base === "" ? [] : base.split("/");
  for (const segment of raw.replace(/^\//, "").split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (parts.length === 0) return null;
      parts.pop();
      continue;
    }
    parts.push(segment);
  }
  return parts.length === 0 ? null : parts.join("/");
}

export function relativeFrom(fromDir: string, target: string): string {
  if (fromDir === "") return target;
  if (target === fromDir) return ".";
  if (target.startsWith(fromDir + "/")) return target.slice(fromDir.length + 1);
  const from = fromDir.split("/");
  const to = target.split("/");
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared++;
  return [...Array(from.length - shared).fill(".."), ...to.slice(shared)].join("/");
}

export function assetDir(docDir: string): string {
  return docDir === "" ? "assets" : `${docDir}/assets`;
}

export function safeBaseName(raw: string): string {
  const withoutExt = raw.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned === "" ? "image" : cleaned.slice(0, 40);
}

export function extensionForMime(mime: string): string {
  const known: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/gif": "gif",
    "image/webp": "webp",
    "image/avif": "avif",
    "image/bmp": "bmp",
    "image/svg+xml": "svg",
  };
  return known[mime] ?? "png";
}

export function uniqueName(existing: readonly string[], base: string, ext: string): string {
  const taken = new Set(existing.map((name) => name.toLowerCase()));
  const first = `${base}.${ext}`;
  if (!taken.has(first.toLowerCase())) return first;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}.${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${base}-${Date.now()}.${ext}`;
}

export function imageMarkdown(alt: string, relativePath: string): string {
  return `![${alt}](${relativePath.replace(/[ %#?]/g, (sign) => encodeURIComponent(sign))})`;
}
