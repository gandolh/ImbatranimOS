export type CloseVerdict = {
  retry: boolean;
  terminal: boolean;
  message: string;
  checkAuth: boolean;
  allowManualRetry: boolean;
  newShell?: true;
};

export const CLOSE_SESSION_REVOKED = 4401;

export const CLOSE_SHELL_ATTACHED = 4409;

export function classifyClose(code: number, reason: string, everOpened: boolean): CloseVerdict {
  if (code === CLOSE_SESSION_REVOKED) {
    return {
      retry: false,
      terminal: true,
      message: "Session ended. Sign in again, then reload the page to come back to this shell.",
      checkAuth: false,
      allowManualRetry: false,
    };
  }

  if (code === CLOSE_SHELL_ATTACHED) {
    return {
      retry: true,
      terminal: false,
      message: "This shell is open in another tab; starting a new one.",
      checkAuth: false,
      allowManualRetry: true,
      newShell: true,
    };
  }

  if (reason === "pty-exit") {
    return {
      retry: false,
      terminal: true,
      message: "Shell exited.",
      checkAuth: false,
      allowManualRetry: true,
    };
  }

  if (reason === "spawn-failed" || code === 1011) {
    return {
      retry: false,
      terminal: true,
      message: "The shell could not be started.",
      checkAuth: false,
      allowManualRetry: true,
    };
  }

  if (code === 1001 || reason === "shutdown") {
    return {
      retry: true,
      terminal: false,
      message: "Backend restarting…",
      checkAuth: false,
      allowManualRetry: true,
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
      allowManualRetry: true,
    };
  }

  if (!everOpened) {
    return {
      retry: true,
      terminal: false,
      message: "Could not reach the shell…",
      checkAuth: true,
      allowManualRetry: true,
    };
  }

  return {
    retry: true,
    terminal: false,
    message: "Disconnected…",
    checkAuth: false,
    allowManualRetry: true,
  };
}

export const MAX_RETRIES = 5;

export function retryDelay(attempt: number): number {
  const capped = Math.min(Math.max(attempt, 1), 4);
  return 1000 * 2 ** (capped - 1);
}
