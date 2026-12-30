export type CloseVerdict = {
  retry: boolean;
  terminal: boolean;
  message: string;
  checkAuth: boolean;
  newShell?: true;
};

export const CLOSE_SESSION_REVOKED = 4401;

export const CLOSE_SHELL_ATTACHED = 4409;

export function classifyClose(code: number, reason: string, everOpened: boolean): CloseVerdict {
  if (code === CLOSE_SESSION_REVOKED) {
    return {
      retry: false,
      terminal: true,
      message: "Session ended. Press Reconnect to come back to this shell.",
      checkAuth: false,
    };
  }

  if (code === CLOSE_SHELL_ATTACHED) {
    return {
      retry: true,
      terminal: false,
      message: "This shell is open in another tab; starting a new one.",
      checkAuth: false,
      newShell: true,
    };
  }

  if (reason === "pty-exit") {
    return {
      retry: false,
      terminal: true,
      message: "Shell exited.",
      checkAuth: false,
    };
  }

  if (reason === "spawn-failed" || code === 1011) {
    return {
      retry: false,
      terminal: true,
      message: "The shell could not be started.",
      checkAuth: false,
    };
  }

  if (code === 1001 || reason === "shutdown") {
    return {
      retry: true,
      terminal: false,
      message: "Backend restarting…",
      checkAuth: false,
    };
  }

  // A bare 1000 is a NORMAL closure per RFC 6455 — the peer shut the connection
  // down deliberately. `pty-exit` above is the specific case we can name; anything
  // else arriving as 1000 is still "someone closed this on purpose", so it gets a
  // manual Reconnect rather than an automatic one. Retrying a clean close means
  // reopening a shell the server just tidied away.
  if (code === 1000) {
    return {
      retry: false,
      terminal: true,
      message: "Connection closed.",
      checkAuth: false,
    };
  }

  if (!everOpened) {
    return {
      retry: true,
      terminal: false,
      message: "Could not reach the shell…",
      checkAuth: true,
    };
  }

  return {
    retry: true,
    terminal: false,
    message: "Disconnected…",
    checkAuth: false,
  };
}

export const MAX_RETRIES = 5;

/** The wait between the tries after those, which go on for as long as the window does. */
export const LATER_RETRY_DELAY = 30_000;

export function retryDelay(attempt: number): number {
  const capped = Math.min(Math.max(attempt, 1), 4);
  return 1000 * 2 ** (capped - 1);
}
