export type Heading = {
  level: number;
  title: string;
  line: number;
  offset: number;
  slug: string;
};

const FENCE = /^ {0,3}(```+|~~~+)(.*)$/;

export function plainTitle(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .trim();
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]+/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

function uniqueSlug(base: string, seen: Map<string, number>): string {
  const used = seen.get(base);
  if (used === undefined) {
    seen.set(base, 0);
    return base;
  }
  const next = used + 1;
  seen.set(base, next);
  return `${base}-${next}`;
}

export function parseHeadings(text: string): Heading[] {
  const out: Heading[] = [];
  const seen = new Map<string, number>();
  let offset = 0;
  let fence: { char: string; length: number } | null = null;

  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (fence === null) {
        fence = { char: marker[0], length: marker.length };
      } else if (marker[0] === fence.char && marker.length >= fence.length && fenceMatch[2].trim() === "") {
        fence = null;
      }
    } else if (fence === null) {
      const heading = /^ {0,3}(#{1,6})(?:\s+(.*))?$/.exec(line);
      if (heading) {
        const raw = (heading[2] ?? "").replace(/\s+#+\s*$/, "");
        const title = plainTitle(raw);
        if (title !== "") {
          out.push({
            level: heading[1].length,
            title,
            line: i + 1,
            offset,
            slug: uniqueSlug(slugify(title), seen),
          });
        }
      }
    }
    offset += line.length + 1;
  }
  return out;
}
