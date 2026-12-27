/** The most a window keeps, in characters (`system.window.saveState`). */
const KEPT_MAX = 512;

/**
 * What a Terminal's window keeps: its shell's token, then the folder that shell is in. The token brings the shell
 * back, and when it has ended, a new one starts in the folder.
 */
export function keptShell(state: string | null): { token: string; folder: string | null } | null {
  if (!state) return null;
  const space = state.indexOf(" ");
  return space === -1
    ? { token: state, folder: null }
    : { token: state.slice(0, space), folder: state.slice(space + 1) || null };
}

/** The state with the shell's folder in it; a folder too long to keep is left out. */
export function inFolder(state: string, folder: string): string {
  const token = keptShell(state)?.token ?? state;
  const kept = `${token} ${folder}`;
  return kept.length <= KEPT_MAX ? kept : token;
}
