export type PasteMove = { from: string; to: string; name: string };

export function pasteMoves(entries: readonly { name: string; path: string }[], destDir: string): PasteMove[] {
  return entries.map((entry) => {
    const name = entry.path.split("/").pop() ?? entry.name;
    return { from: entry.path, to: destDir ? `${destDir}/${name}` : name, name };
  });
}

export function isNoOpPaste(move: PasteMove): boolean {
  return move.from === move.to;
}

/** `reason` is what the server said about the first entry that failed. */
export function pasteFailureMessage(
  mode: "copy" | "cut",
  failed: readonly PasteMove[],
  total: number,
  reason?: string,
): string | null {
  if (failed.length === 0) return null;
  if (total === 1 && reason === "Destination already exists") return `"${failed[0].name}" already exists here.`;
  const verb = mode === "cut" ? "move" : "paste";
  if (total === 1) return `Could not ${verb} “${failed[0].name}”.`;
  return `Could not ${verb} ${failed.length} of ${total} items.`;
}
