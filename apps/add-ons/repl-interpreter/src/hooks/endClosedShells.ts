import { MAX_RETRIES, retryDelay } from "../lib/closeReason";
import { closedShells, forgetClosedShell, type ClosedShell } from "./closedShells";

let timer: ReturnType<typeof setTimeout> | undefined;
/** The call that asks now; an older one that still waits for an answer starts no more tries. */
let current = 0;

/**
 * Ask the server to end each shell whose window was closed without it hearing so, now, and again with the delays of a
 * Terminal's own connection while there are any left. A new call starts over: the connection may just have come back.
 */
export function endClosedShells(): void {
  void askAll(++current, 1);
}

async function askAll(call: number, attempt: number): Promise<void> {
  clearTimeout(timer);
  await Promise.all(closedShells().map(ask));
  if (call !== current || attempt > MAX_RETRIES || closedShells().length === 0) return;
  timer = setTimeout(() => void askAll(call, attempt + 1), retryDelay(attempt));
}

/** The server answers the same for a shell that ended, one that another tab shows and one it doesn't know. */
async function ask(shell: ClosedShell): Promise<void> {
  const base = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
  try {
    const answer = await fetch(`${base}/pty/shells/${shell.desktop}/${shell.token}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (answer.ok) forgetClosedShell(shell);
  } catch {
    // No connection yet: it stays in the list.
  }
}
