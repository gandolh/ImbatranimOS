export function parentOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

export function scopeLabel(rootLabel: string, path: string): string {
  return path ? `/${path}` : rootLabel;
}

export function resultCountLabel(count: number): string {
  return `${count} result${count === 1 ? "" : "s"}`;
}

export function truncationNote(shown: number): string {
  return `Stopped early — first ${shown} shown. Narrow the search or look in a smaller folder.`;
}
