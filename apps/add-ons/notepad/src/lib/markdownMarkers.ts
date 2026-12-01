export type Selection = { start: number; end: number };

export type EditResult = { text: string; start: number; end: number };

function trimSelection(text: string, sel: Selection): Selection {
  let { start, end } = sel;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return { start, end };
}

export function toggleInline(text: string, sel: Selection, marker: string): EditResult {
  const { start, end } = trimSelection(text, sel);
  const len = marker.length;

  if (start === end) {
    return {
      text: text.slice(0, start) + marker + marker + text.slice(start),
      start: start + len,
      end: start + len,
    };
  }

  if (text.slice(start - len, start) === marker && text.slice(end, end + len) === marker) {
    return {
      text: text.slice(0, start - len) + text.slice(start, end) + text.slice(end + len),
      start: start - len,
      end: end - len,
    };
  }

  const inner = text.slice(start, end);
  if (inner.length >= len * 2 && inner.startsWith(marker) && inner.endsWith(marker)) {
    const stripped = inner.slice(len, inner.length - len);
    return {
      text: text.slice(0, start) + stripped + text.slice(end),
      start,
      end: start + stripped.length,
    };
  }

  return {
    text: text.slice(0, start) + marker + inner + marker + text.slice(end),
    start: start + len,
    end: end + len,
  };
}

function lineSpan(text: string, sel: Selection): { from: number; to: number } {
  const from = text.lastIndexOf("\n", Math.max(0, sel.start - 1)) + 1;
  const nextBreak = text.indexOf("\n", sel.end);
  return { from, to: nextBreak === -1 ? text.length : nextBreak };
}

function mapLines(text: string, sel: Selection, transform: (line: string, index: number) => string): EditResult {
  const { from, to } = lineSpan(text, sel);
  const lines = text.slice(from, to).split("\n");
  let index = 0;
  const next = lines.map((line) => (line.trim() === "" ? line : transform(line, index++)));
  const joined = next.join("\n");
  return {
    text: text.slice(0, from) + joined + text.slice(to),
    start: from,
    end: from + joined.length,
  };
}

function indentOf(line: string): string {
  return /^\s*/.exec(line)?.[0] ?? "";
}

const BULLET = /^(\s*)[-*+] (.*)$/;
const TASK = /^(\s*)[-*+] \[[ xX]\] (.*)$/;
const ORDERED = /^(\s*)\d+\. (.*)$/;
const QUOTE = /^(\s*)> ?(.*)$/;
const HEADING = /^(#{1,6}) (.*)$/;

export function toggleBullet(text: string, sel: Selection): EditResult {
  const { from, to } = lineSpan(text, sel);
  const body = text
    .slice(from, to)
    .split("\n")
    .filter((l) => l.trim() !== "");
  const allBulleted = body.length > 0 && body.every((l) => BULLET.test(l) && !TASK.test(l));
  return mapLines(text, sel, (line) => {
    if (allBulleted) return line.replace(BULLET, "$1$2");
    const stripped = stripListMarkers(line);
    return `${indentOf(line)}- ${stripped}`;
  });
}

export function toggleOrdered(text: string, sel: Selection): EditResult {
  const { from, to } = lineSpan(text, sel);
  const body = text
    .slice(from, to)
    .split("\n")
    .filter((l) => l.trim() !== "");
  const allOrdered = body.length > 0 && body.every((l) => ORDERED.test(l));
  return mapLines(text, sel, (line, index) => {
    if (allOrdered) return line.replace(ORDERED, "$1$2");
    return `${indentOf(line)}${index + 1}. ${stripListMarkers(line)}`;
  });
}

export function toggleTask(text: string, sel: Selection): EditResult {
  const { from, to } = lineSpan(text, sel);
  const body = text
    .slice(from, to)
    .split("\n")
    .filter((l) => l.trim() !== "");
  const allTasks = body.length > 0 && body.every((l) => TASK.test(l));
  return mapLines(text, sel, (line) => {
    if (allTasks) return line.replace(TASK, "$1$2");
    return `${indentOf(line)}- [ ] ${stripListMarkers(line)}`;
  });
}

export function toggleQuote(text: string, sel: Selection): EditResult {
  const { from, to } = lineSpan(text, sel);
  const body = text
    .slice(from, to)
    .split("\n")
    .filter((l) => l.trim() !== "");
  const allQuoted = body.length > 0 && body.every((l) => QUOTE.test(l));
  return mapLines(text, sel, (line) =>
    allQuoted ? line.replace(QUOTE, "$1$2") : `${indentOf(line)}> ${line.trimStart()}`,
  );
}

function stripListMarkers(line: string): string {
  const body = line.trimStart();
  return body
    .replace(/^[-*+] \[[ xX]\] /, "")
    .replace(/^[-*+] /, "")
    .replace(/^\d+\. /, "");
}

export function setHeading(text: string, sel: Selection, level: 1 | 2 | 3 | 4 | 5 | 6): EditResult {
  const hashes = "#".repeat(level);
  const { from, to } = lineSpan(text, sel);
  const body = text
    .slice(from, to)
    .split("\n")
    .filter((l) => l.trim() !== "");
  const allAtLevel = body.length > 0 && body.every((l) => HEADING.exec(l)?.[1].length === level);
  return mapLines(text, sel, (line) => {
    const bare = line.replace(HEADING, "$2").trimStart();
    return allAtLevel ? bare : `${hashes} ${bare}`;
  });
}

export function toggleTaskAtLine(text: string, line: number): string {
  const lines = text.split("\n");
  const index = line - 1;
  if (index < 0 || index >= lines.length) return text;
  const current = lines[index];
  const match = /^(\s*[-*+] \[)([ xX])(\].*)$/.exec(current);
  if (!match) return text;
  const next = match[2] === " " ? "x" : " ";
  return [...lines.slice(0, index), `${match[1]}${next}${match[3]}`, ...lines.slice(index + 1)].join("\n");
}

function looksLikeUrl(value: string): boolean {
  return /^(https?:\/\/|mailto:|\/|\.{1,2}\/)\S*$/.test(value.trim());
}

export function applyLink(text: string, sel: Selection): EditResult {
  const { start, end } = trimSelection(text, sel);
  const inner = text.slice(start, end);

  if (inner && looksLikeUrl(inner)) {
    const next = `[](${inner})`;
    return { text: text.slice(0, start) + next + text.slice(end), start: start + 1, end: start + 1 };
  }

  const placeholder = "https://";
  const label = inner || "link";
  const next = `[${label}](${placeholder})`;
  const urlAt = start + label.length + 3;
  return {
    text: text.slice(0, start) + next + text.slice(end),
    start: urlAt,
    end: urlAt + placeholder.length,
  };
}

function insertBlock(text: string, sel: Selection, block: string): { text: string; at: number } {
  const { from, to } = lineSpan(text, sel);
  const before = text.slice(0, from);
  const after = text.slice(to);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const currentLine = text.slice(from, to);
  const keep = currentLine.trim() === "" ? "" : currentLine + "\n\n";
  const at = before.length + lead.length + keep.length;
  return { text: before + lead + keep + block + after, at };
}

export const TABLE_SKELETON = ["| Column | Column |", "| --- | --- |", "|  |  |", "|  |  |"].join("\n");

export function insertTable(text: string, sel: Selection): EditResult {
  const { text: next, at } = insertBlock(text, sel, TABLE_SKELETON);
  const firstCell = at + 2;
  return { text: next, start: firstCell, end: firstCell + "Column".length };
}

export function toggleFence(text: string, sel: Selection): EditResult {
  const { from, to } = lineSpan(text, sel);
  const block = text.slice(from, to);
  const lines = block.split("\n");
  if (lines.length >= 2 && /^```/.test(lines[0]) && /^```\s*$/.test(lines[lines.length - 1])) {
    const inner = lines.slice(1, -1).join("\n");
    return {
      text: text.slice(0, from) + inner + text.slice(to),
      start: from,
      end: from + inner.length,
    };
  }

  const prevFrom = from > 0 ? text.lastIndexOf("\n", from - 2) + 1 : -1;
  const prevLine = prevFrom >= 0 ? text.slice(prevFrom, from - 1) : null;
  const nextFrom = to < text.length ? to + 1 : -1;
  const nextTo =
    nextFrom >= 0 ? (text.indexOf("\n", nextFrom) === -1 ? text.length : text.indexOf("\n", nextFrom)) : -1;
  const nextLine = nextFrom >= 0 ? text.slice(nextFrom, nextTo) : null;
  if (prevLine !== null && nextLine !== null && /^```/.test(prevLine) && /^```\s*$/.test(nextLine)) {
    return {
      text: text.slice(0, prevFrom) + block + text.slice(nextTo),
      start: prevFrom,
      end: prevFrom + block.length,
    };
  }
  if (block.trim() === "") {
    const { text: next, at } = insertBlock(text, sel, "```\n\n```");
    return { text: next, start: at + 3, end: at + 3 };
  }
  const fenced = "```\n" + block + "\n```";
  return {
    text: text.slice(0, from) + fenced + text.slice(to),
    start: from + 4,
    end: from + 4 + block.length,
  };
}
