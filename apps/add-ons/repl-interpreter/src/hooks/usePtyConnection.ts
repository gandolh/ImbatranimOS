import { useCallback, useEffect, useRef, useState } from "react";
import type { Terminal as XTerm } from "@xterm/xterm";
import { desktopSessionId } from "@imbatranim/ui";
import { buildPtyUrl, type StartFolder } from "../ptyUrl";
import { classifyClose, LATER_RETRY_DELAY, MAX_RETRIES, retryDelay } from "../lib/closeReason";
import { closedShells, forgetClosedShell, noteClosedShell, type ClosedShell } from "./closedShells";
import { endClosedShells } from "./endClosedShells";

export type PtyStatus =
  | { kind: "connecting" }
  | { kind: "open" }
  | { kind: "retrying"; attempt: number; message: string }
  | { kind: "closed"; message: string };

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
    /** Moves on when an answer of `/me` that is still on its way no longer says anything about this window. */
    let era = 0;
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

    const describeAuthFailure = async (): Promise<{ message: string; signedOut: boolean } | null> => {
      try {
        const base = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
        const res = await fetch(`${base}/me`, { credentials: "include" });
        if (res.ok) return null;
        if (res.status === 401) return { message: "Signed out. Sign in again from the desktop.", signedOut: true };
        if (res.status === 403) return { message: "This account has no access to this system.", signedOut: true };
        return { message: "The backend is not reachable.", signedOut: false };
      } catch {
        return { message: "The backend is not reachable.", signedOut: false };
      }
    };

    /** Ends the wait and drops the socket, whose close is then not heard. */
    const drop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      const ws = socket;
      socket = null;
      try {
        ws?.close();
      } catch {
        /* already gone */
      }
    };

    /** After the last of the first tries the bar says any reason `/me` gives; a later try changes it only for a sign-in. */
    const sayWhy = (gaveUp: boolean) => {
      const asked = era;
      void describeAuthFailure().then((why) => {
        if (!why || disposed || asked !== era || (!gaveUp && !why.signedOut)) return;
        if (why.signedOut) {
          era += 1;
          drop();
        }
        writeStatus(why.message);
        setStatus({ kind: "closed", message: why.message });
      });
    };

    function connect() {
      const term = getTerm();
      if (disposed || !term) return;

      // A try after the first ones says nothing until it has a connection.
      if (attempt <= MAX_RETRIES) setStatus({ kind: "connecting" });
      let everOpened = false;

      const folder = resume ? keep?.folder?.() : null;
      const from = resume ? (folder ? { cwd: folder } : null) : start;
      const ws = new WebSocket(buildPtyUrl(term.cols, term.rows, { token, resume }, from));
      socket = ws;

      ws.onopen = () => {
        everOpened = true;
        attempt = 0;
        era += 1;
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
        if (disposed || socket !== ws) return;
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
          era += 1;
          writeStatus(verdict.message);
          setStatus({ kind: "closed", message: verdict.message });
          return;
        }

        attempt += 1;
        if (attempt <= MAX_RETRIES) {
          const delay = retryDelay(attempt);
          writeStatus(`${verdict.message} reconnecting in ${Math.round(delay / 1000)}s…`);
          setStatus({ kind: "retrying", attempt, message: verdict.message });
          connectIn(delay);
          return;
        }

        const gaveUp = attempt === MAX_RETRIES + 1;
        if (gaveUp) {
          writeStatus(verdict.message);
          setStatus({ kind: "closed", message: verdict.message });
        }
        connectIn(LATER_RETRY_DELAY);
        if (verdict.checkAuth) sayWhy(gaveUp);
      };

      ws.onerror = () => {};
    }

    function connectIn(delay: number) {
      timer = setTimeout(() => {
        timer = null;
        connect();
      }, delay);
    }

    // Only a wait is cut short: a try under way is left alone, and where nothing waits nothing tries.
    const connectNow = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      connect();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") connectNow();
    };

    const reconnect = () => {
      if (disposed) return;
      attempt = 0;
      era += 1;
      drop();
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
    window.addEventListener("online", connectNow);
    document.addEventListener("visibilitychange", onVisibility);
    connect();

    return () => {
      disposed = true;
      apiRef.current = null;
      window.removeEventListener("online", connectNow);
      document.removeEventListener("visibilitychange", onVisibility);
      drop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generation]);

  const sendInput = useCallback((data: string) => apiRef.current?.sendInput(data), []);
  const sendResize = useCallback((cols: number, rows: number) => apiRef.current?.sendResize(cols, rows), []);
  const reconnect = useCallback(() => apiRef.current?.reconnect(), []);
  const sendClose = useCallback(() => apiRef.current?.sendClose(), []);

  return { status, sendInput, sendResize, sendClose, reconnect };
}
