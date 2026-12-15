/** A window's progress in words, as a task button's label and the windows sheet's row say it; null when there is none. */
export function progressWords(progress: { state: string; value?: number | undefined } | null): string | null {
  if (!progress) return null;
  if (progress.state === "normal") return progress.value === undefined ? "working" : `${progress.value}% done`;
  if (progress.state === "error") return "failed";
  if (progress.state === "paused") return progress.value === undefined ? "paused" : `paused at ${progress.value}%`;
  if (progress.state === "indeterminate") return "working";
  return null;
}
