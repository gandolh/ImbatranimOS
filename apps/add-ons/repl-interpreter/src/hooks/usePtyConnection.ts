import { useCallback, useEffect, useRef, useState } from "react";
import type { Terminal as XTerm } from "@xterm/xterm";
import { desktopSessionId } from "@imbatranim/ui";
import { buildPtyUrl, type StartFolder } from "../ptyUrl";
import { classifyClose, MAX_RETRIES, retryDelay } from "../lib/closeReason";
import { closedShells, forgetClosedShell, noteClosedShell, type ClosedShell } from "./closedShells";
import { endClosedShells } from "./endClosedShells";

export type PtyStatus =
  | { kind: "connecting" }
  | { kind: "open" }
  | { kind: "retrying"; attempt: number; message: string }
  | { kind: "closed"; message: string; canRetry: boolean };

type UsePtyConnectionArgs = {
  getTerm: () => XTerm | null;
  generation: number;
  keep?: ShellTokenKeep;
  start?: StartFolder | null;
  /** The shell's output, after the terminal has taken it in. Never the lines this hook writes itself. */
  onOutput?: (data: string | Uint8Array) => void;
};

export type ShellTokenKeep = {
  saved(): string | null;
  save(token: string | null): void;
  /** The folder the shell was in, where a new one starts when it has ended. */
  folder?(): string | null;
};

function newToken(): string {
  return crypto.randomUUID();
}

const REPLAY = "\x1bc";

export function usePtyConnection({ getTerm, generation, keep, start, onOutput }: UsePtyConnectionArgs) {
  const [status, setStatus] = useState<PtyStatus>({ kind: "connecting" });

  const apiRef = useRef<{
    sendInput: (data: string) => void;
    sendResize: (cols: number, rows: number) => void;
    sendClose: () => void;
    reconnect: () => void;
  } | null>(null);

  useEffect(() => {
    if (generation <= 0) return;

    let disposed = false;
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let pending: string[] = [];
    const kept = keep?.saved() ?? null;
    let token = kept ?? newToken();
    let resume = kept !== null;
    if (kept === null) keep?.save(token);
    let replaying = false;
    /** The shell of a window that the person closed: written down until its socket has closed cleanly. */
    let closed: ClosedShell | null = null;

    const writeStatus = (text: string) => getTerm()?.write(`\r\n\x1b[2m${text}\x1b[0m\r\n`);

    const sendFrame = (frame: string) => {
      if (socket && socket.readyState === WebSocket.OPEN) socket.send(frame);
      else pending.push(frame);
    };

    const sendResize = (cols: number, rows: number) => {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "resize", cols, rows }));
      }
    };

    const describeAuthFailure = async (): Promise<string | null> => {
      try {
        const base = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
        const res = await fetch(`${base}/me`, { credentials: "include" });
        if (res.ok) return null;
        if (res.status === 401) return "Signed out. Sign in again from the desktop.";
        if (res.status === 403) return "This account has no access to this system.";
        return "The backend is not reachable.";
      } catch {
        return "The backend is not reachable.";
      }
    };

    function connect() {
      const term = getTerm();
      if (disposed || !term) return;

      setStatus({ kind: "connecting" });
      let everOpened = false;

      const folder = resume ? keep?.folder?.() : null;
      const from = resume ? (folder ? { cwd: folder } : null) : start;
      const ws = new WebSocket(buildPtyUrl(term.cols, term.rows, { token, resume }, from));
      socket = ws;

      ws.onopen = () => {
        everOpened = true;
        attempt = 0;
        resume = true;
        setStatus({ kind: "open" });
        for (const frame of pending) ws.send(frame);
        pending = [];
        const live = getTerm();
        if (live) sendResize(live.cols, live.rows);
        if (closedShells().length > 0) endClosedShells();
      };

      let first = true;
      ws.onmessage = (ev) => {
        const data = typeof ev.data === "string" ? ev.data : new Uint8Array(ev.data as ArrayBuffer);
        const replay = first && typeof data === "string" && data.startsWith(REPLAY);
        first = false;
        const live = getTerm();
        if (!live) return;
        if (!replay) {
          live.write(data, () => onOutput?.(data));
          return;
        }
        replaying = true;
        live.write(data, () => {
          replaying = false;
          onOutput?.(data);
        });
      };

      ws.onclose = (ev) => {
        if (closed && ev.wasClean) forgetClosedShell(closed);
        else if (closed) endClosedShells();
        if (disposed) return;
        socket = null;
        const verdict = classifyClose(ev.code, ev.reason ?? "", everOpened);

        if (verdict.newShell) {
          token = newToken();
          resume = false;
          keep?.save(token);
          writeStatus(verdict.message);
          connect();
          return;
        }

        if (!verdict.retry) {
          writeStatus(verdict.message);
          setStatus({
            kind: "closed",
            message: verdict.message,
            canRetry: verdict.allowManualRetry,
          });
          return;
        }

        attempt += 1;
        if (attempt > MAX_RETRIES) {
          const give = `${verdict.message} Giving up after ${MAX_RETRIES} attempts.`;
          writeStatus(give);
          setStatus({ kind: "closed", message: give, canRetry: true });
          if (verdict.checkAuth) {
            void describeAuthFailure().then((detail) => {
              if (!detail || disposed) return;
              writeStatus(detail);
              setStatus({ kind: "closed", message: detail, canRetry: true });
            });
          }
          return;
        }

        const delay = retryDelay(attempt);
        writeStatus(`${verdict.message} reconnecting in ${Math.round(delay / 1000)}s…`);
        setStatus({ kind: "retrying", attempt, message: verdict.message });
        timer = setTimeout(() => {
          timer = null;
          connect();
        }, delay);
      };

      ws.onerror = () => {};
    }

    const reconnect = () => {
      if (disposed) return;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      attempt = 0;
      const existing = socket;
      socket = null;
      try {
        existing?.close();
      } catch {
        /* already gone */
      }
      writeStatus("reconnecting…");
      connect();
    };

    const sendClose = () => {
      closed = { desktop: desktopSessionId(), token };
      noteClosedShell(closed);
      if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "close" }));
      else endClosedShells();
    };

    apiRef.current = {
      sendInput: (data) => {
        if (!replaying) sendFrame(JSON.stringify({ type: "input", data }));
      },
      sendResize,
      sendClose,
      reconnect,
    };
    connect();

    return () => {
      disposed = true;
      apiRef.current = null;
      if (timer) clearTimeout(timer);
      timer = null;
      const ws = socket;
      socket = null;
      try {
        ws?.close();
      } catch {
        /* noop */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generation]);

  const sendInput = useCallback((data: string) => apiRef.current?.sendInput(data), []);
  const sendResize = useCallback((cols: number, rows: number) => apiRef.current?.sendResize(cols, rows), []);
  const reconnect = useCallback(() => apiRef.current?.reconnect(), []);
  const sendClose = useCallback(() => apiRef.current?.sendClose(), []);

  return { status, sendInput, sendResize, sendClose, reconnect };
}
