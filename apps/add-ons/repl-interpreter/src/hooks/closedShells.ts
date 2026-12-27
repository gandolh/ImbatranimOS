/** A shell whose Terminal window the person closed, by the names the server knows it by. */
export type ClosedShell = { desktop: string; token: string };

const KEY = "imbatranimos:terminal-closed-shells";

function isShell(value: unknown): value is ClosedShell {
  const { desktop, token } = (value ?? {}) as Record<string, unknown>;
  return typeof desktop === "string" && typeof token === "string";
}

/**
 * The shells whose windows were closed and whose end the server hasn't confirmed. The list lives with the tab, over a
 * reload too. A tab that never comes back needs none: the server's copy of the desktop has the window then.
 */
export function closedShells(): ClosedShell[] {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter(isShell) : [];
  } catch {
    return [];
  }
}

function keep(shells: ClosedShell[]): void {
  try {
    if (shells.length > 0) sessionStorage.setItem(KEY, JSON.stringify(shells));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Without storage a shell waits for its desktop's end, as it did before.
  }
}

const others = (shell: ClosedShell): ClosedShell[] =>
  closedShells().filter((s) => s.desktop !== shell.desktop || s.token !== shell.token);

export function noteClosedShell(shell: ClosedShell): void {
  keep([...others(shell), shell]);
}

export function forgetClosedShell(shell: ClosedShell): void {
  keep(others(shell));
}
