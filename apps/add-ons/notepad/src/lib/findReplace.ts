export type Match = { start: number; end: number };

export function findMatches(text: string, query: string, caseSensitive: boolean): Match[] {
  if (!query) return [];
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const out: Match[] = [];
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) break;
    out.push({ start: at, end: at + needle.length });
    from = at + needle.length;
  }
  return out;
}

export function matchIndexFrom(matches: Match[], caret: number, direction: 1 | -1): number {
  if (matches.length === 0) return -1;
  if (direction === 1) {
    const at = matches.findIndex((m) => m.start >= caret);
    return at === -1 ? 0 : at;
  }
  for (let i = matches.length - 1; i >= 0; i--) {
    if (matches[i].end <= caret) return i;
  }
  return matches.length - 1;
}

export function replaceRange(text: string, match: Match, replacement: string): { text: string; caret: number } {
  return {
    text: text.slice(0, match.start) + replacement + text.slice(match.end),
    caret: match.start + replacement.length,
  };
}

export function replaceAll(
  text: string,
  query: string,
  replacement: string,
  caseSensitive: boolean,
): { text: string; count: number } {
  const matches = findMatches(text, query, caseSensitive);
  if (matches.length === 0) return { text, count: 0 };
  let out = "";
  let cursor = 0;
  for (const m of matches) {
    out += text.slice(cursor, m.start) + replacement;
    cursor = m.end;
  }
  out += text.slice(cursor);
  return { text: out, count: matches.length };
}

export type MinimalEdit = {
  start: number;
  end: number;
  insert: string;
};

export function minimalEdit(before: string, after: string): MinimalEdit {
  if (before === after) return { start: 0, end: 0, insert: "" };

  let prefix = 0;
  const maxPrefix = Math.min(before.length, after.length);
  while (prefix < maxPrefix && before[prefix] === after[prefix]) prefix++;

  let suffix = 0;
  const maxSuffix = maxPrefix - prefix;
  while (suffix < maxSuffix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) {
    suffix++;
  }

  return {
    start: prefix,
    end: before.length - suffix,
    insert: after.slice(prefix, after.length - suffix),
  };
}

export function caretPosition(text: string, caret: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(text.length, Number.isFinite(caret) ? caret : 0));
  const before = text.slice(0, clamped);
  const lastBreak = before.lastIndexOf("\n");
  return {
    line: before.split("\n").length,
    column: clamped - lastBreak,
  };
}

export function textStats(text: string): { chars: number; words: number; lines: number } {
  const trimmed = text.trim();
  return {
    chars: [...text].length,
    words: trimmed === "" ? 0 : trimmed.split(/\s+/).length,
    lines: text === "" ? 1 : text.split("\n").length,
  };
}
