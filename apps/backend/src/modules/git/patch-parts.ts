const HUNK = /^@@ -(\d+)(,\d+)? \+(\d+)(,\d+)? @@/;

/** How many lines of a file lie before a hunk. A hunk with no line on a side gives the line it comes after there. */
const linesBefore = (start: number, count: number) => (count === 0 ? start : start - 1);

/**
 * A patch in its parts, one for each file, with each hunk's place counted for this patch
 * alone.
 *
 * `git apply` looks for a hunk from the line on that its header gives in the result, and
 * takes the first place that fits. That line counts the hunks before it in the diff, so a
 * hunk that is sent without them would be looked for too far down or too far up. Its line
 * in the file it is applied to is right, and the other one follows from it and from the
 * hunks before it in the patch. With `reverse` the two sides change places.
 *
 * A hunk is as long as its header says, because a line of its content can look like the
 * header of a file.
 */
export function patchParts(patch: string, reverse: boolean): string[] {
  const parts: string[] = [];
  let hunks = 0;
  let added = 0;
  let oldLeft = 0;
  let newLeft = 0;
  for (const line of patch.split(/(?<=\n)/)) {
    const mark = line[0];
    if ((oldLeft > 0 || newLeft > 0) && "-+ \\\n".includes(mark)) {
      if (mark !== "+" && mark !== "\\") oldLeft--;
      if (mark !== "-" && mark !== "\\") newLeft--;
      parts[parts.length - 1] += line;
      continue;
    }
    if (parts.length === 0 || line.startsWith("diff --git ") || (hunks > 0 && line.startsWith("--- "))) {
      parts.push("");
      hunks = 0;
      added = 0;
    }
    oldLeft = newLeft = 0;
    const [header, oldAt, oldCount = "", newAt, newCount = ""] = HUNK.exec(line) ?? [];
    if (header === undefined) {
      parts[parts.length - 1] += line;
      continue;
    }
    oldLeft = Number(oldCount.slice(1) || 1);
    newLeft = Number(newCount.slice(1) || 1);
    const before = reverse ? linesBefore(Number(newAt), newLeft) - added : linesBefore(Number(oldAt), oldLeft) + added;
    const start = Math.max(0, before + ((reverse ? oldLeft : newLeft) === 0 ? 0 : 1));
    const places = reverse ? `-${start}${oldCount} +${newAt}${newCount}` : `-${oldAt}${oldCount} +${start}${newCount}`;
    parts[parts.length - 1] += `@@ ${places} @@${line.slice(header.length)}`;
    hunks++;
    added += newLeft - oldLeft;
  }
  return parts;
}
