// @vitest-environment jsdom
import { act, useCallback, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Terminal as XTerm } from "@xterm/xterm";
import { desktopSessionId } from "@imbatranim/ui";
import { usePtyConnection, type ShellTokenKeep } from "./usePtyConnection";
import { startFolderFrom, type StartFolder } from "../ptyUrl";
import { closedShells, noteClosedShell } from "./closedShells";

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: ((ev: { code: number; reason: string; wasClean: boolean }) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  send(frame: string) {
    this.sent.push(frame);
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  end(code: number, reason = "") {
    this.readyState = 3;
    this.onclose?.({ code, reason, wasClean: code !== 1006 });
  }
  param(name: string) {
    return new URL(this.url).searchParams.get(name);
  }
}

const written: string[] = [];
const heard: (string | Uint8Array)[] = [];
let parsed: (() => void) | undefined;
const fakeTerm = {
  cols: 80,
  rows: 24,
  write: (d: string, cb?: () => void) => {
    written.push(d);
    parsed = cb;
  },
} as unknown as XTerm;

type Api = ReturnType<typeof usePtyConnection>;
const exposed: { api: Api | null } = { api: null };
function Probe({
  keep,
  start,
  expose,
}: {
  keep?: ShellTokenKeep;
  start?: StartFolder | null;
  expose: (api: Api) => void;
}) {
  const getTerm = useCallback(() => fakeTerm, []);
  const onOutput = useCallback((data: string | Uint8Array) => heard.push(data), []);
  const api = usePtyConnection({ getTerm, generation: 1, keep, start, onOutput });
  useEffect(() => expose(api));
  return null;
}

function windowState(initial: string | null = null) {
  let value = initial;
  return {
    saved: () => value,
    save: (token: string | null) => {
      value = token;
    },
    get value() {
      return value;
    },
  };
}

/** The requests of the page; none is answered. */
let request: ReturnType<typeof vi.fn<(url: string, init?: RequestInit) => Promise<Response>>>;
const asked = () => request.mock.calls.map(([url, init]) => `${init?.method} ${url}`);

let container: HTMLDivElement;
let root: Root;
const mount = (keep?: ShellTokenKeep, start?: StartFolder | null) => {
  act(() => {
    root.render(
      <Probe
        keep={keep}
        start={start}
        expose={(api) => {
          exposed.api = api;
        }}
      />,
    );
  });
};
const last = () => {
  const s = FakeSocket.all.at(-1);
  if (!s) throw new Error("no socket");
  return s;
};

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  written.length = 0;
  heard.length = 0;
  vi.stubGlobal("WebSocket", FakeSocket);
  sessionStorage.clear();
  request = vi.fn(() => new Promise<Response>(() => undefined));
  vi.stubGlobal("fetch", request);
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the shell a Terminal window names", () => {
  it("starts a shell under a new token, and keeps the token with the window", () => {
    const keep = windowState();
    mount(keep);
    expect(last().param("resume")).toBeNull();
    expect(last().param("shell")).toBe(keep.value);
    expect(keep.value).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("comes back to the kept shell after a reload", () => {
    mount(windowState("kept-token-1"));
    expect(last().param("resume")).toBe("kept-token-1");
    expect(last().param("shell")).toBeNull();
  });

  it("names the folder the kept shell was in, for a new shell when that one has ended, and not where it first started", () => {
    mount({ ...windowState("kept-token-1"), folder: () => "/srv/work" }, { cwd: "/srv" });
    expect(last().param("resume")).toBe("kept-token-1");
    expect(last().param("cwd")).toBe("/srv/work");
  });

  it("comes back to the same shell when a dropped socket reconnects", () => {
    const keep = windowState();
    mount(keep);
    const first = last();
    act(() => first.open());
    act(() => first.end(1006));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(FakeSocket.all).toHaveLength(2);
    expect(last().param("resume")).toBe(keep.value);
  });

  it("starts a shell of its own when another tab holds the kept one", () => {
    const keep = windowState("copied-token");
    mount(keep);
    act(() => last().open());
    act(() => last().end(4409, "shell-attached"));
    expect(FakeSocket.all).toHaveLength(2);
    expect(keep.value).not.toBe("copied-token");
    expect(last().param("shell")).toBe(keep.value);
    expect(written.join("")).toContain("open in another tab");
  });

  it("still names its shell when the window keeps nothing, for as long as the mount lasts", () => {
    mount();
    const token = last().param("shell");
    expect(token).not.toBeNull();
    act(() => last().open());
    act(() => last().end(1006));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(last().param("resume")).toBe(token);
  });
});

describe("an ended sign-in", () => {
  const signInEnds = () => {
    const keep = windowState();
    mount(keep);
    act(() => last().open());
    act(() => last().end(4401, "session-revoked"));
    return keep;
  };

  it("leaves the shell alone until somebody asks for it, then brings back the same one", () => {
    const keep = signInEnds();
    const ended = "Session ended. Press Reconnect to come back to this shell.";
    expect(exposed.api?.status).toEqual({ kind: "closed", message: ended });
    expect(written.join("")).toContain(ended);
    act(() => {
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    });
    expect(FakeSocket.all).toHaveLength(1);

    act(() => exposed.api?.reconnect());
    expect(FakeSocket.all).toHaveLength(2);
    expect(last().param("resume")).toBe(keep.value);
    act(() => last().open());
    expect(exposed.api?.status).toEqual({ kind: "open" });
  });

  it("says to sign in when it is asked before the new sign-in, and can be asked again after it", async () => {
    request.mockResolvedValue(new Response(null, { status: 401 }));
    const keep = signInEnds();
    act(() => exposed.api?.reconnect());
    for (const seconds of [1, 2, 4, 8, 8]) {
      act(() => last().end(1006));
      expect(exposed.api?.status.kind).toBe("retrying");
      act(() => {
        vi.advanceTimersByTime(seconds * 1000);
      });
    }
    await act(async () => last().end(1006));
    expect(exposed.api?.status).toEqual({ kind: "closed", message: "Signed out. Sign in again from the desktop." });
    expect(FakeSocket.all).toHaveLength(7);

    act(() => exposed.api?.reconnect());
    expect(last().param("resume")).toBe(keep.value);
    act(() => last().open());
    expect(exposed.api?.status).toEqual({ kind: "open" });
  });
});

describe("the folder a shell starts in", () => {
  it("goes in the URL when the window starts its shell, and not when it comes back to one", () => {
    mount(windowState(), { cwd: "/tmp/x y" });
    expect(last().param("cwd")).toBe("/tmp/x y");
    act(() => last().open());
    act(() => last().end(1006));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(last().param("cwd")).toBeNull();
  });

  it("names a Files root and a path in it", () => {
    mount(windowState(), { root: "home", path: "projects/x" });
    expect(last().param("root")).toBe("home");
    expect(last().param("path")).toBe("projects/x");
  });

  it("reads a launch payload's folder, and nothing else", () => {
    expect(startFolderFrom({ cwd: "/tmp" })).toEqual({ cwd: "/tmp" });
    expect(startFolderFrom({ root: "home", path: "a" })).toEqual({ root: "home", path: "a" });
    expect(startFolderFrom({ cwd: "relative" })).toBeNull();
    expect(startFolderFrom("cwd")).toBeNull();
    expect(startFolderFrom(undefined)).toBeNull();
  });
});

describe("coming back to a shell", () => {
  it("sends none of xterm's answers to the replayed output's queries, then input again", () => {
    mount(windowState("kept-token-1"));
    const socket = last();
    act(() => socket.open());
    act(() => socket.onmessage?.({ data: "\x1bc~ # \x1b[6n" }));
    expect(written.at(-1)).toBe("\x1bc~ # \x1b[6n");
    act(() => {
      exposed.api?.sendInput("\x1b[1;5R");
    });
    expect(socket.sent.filter((f) => f.includes("input"))).toEqual([]);

    act(() => parsed?.());
    act(() => {
      exposed.api?.sendInput("l");
    });
    expect(socket.sent).toContain(JSON.stringify({ type: "input", data: "l" }));
  });

  it("treats a reset later in the stream as output, not a replay", () => {
    mount(windowState());
    const socket = last();
    act(() => socket.open());
    act(() => socket.onmessage?.({ data: "hello" }));
    act(() => socket.onmessage?.({ data: "\x1bc" }));
    act(() => {
      exposed.api?.sendInput("l");
    });
    expect(socket.sent).toContain(JSON.stringify({ type: "input", data: "l" }));
  });
});

describe("what is handed on as the shell's output", () => {
  it("is each message once the terminal has taken it in, and none of the hook's own lines", () => {
    mount(windowState("kept-token-1"));
    act(() => last().open());
    act(() => last().onmessage?.({ data: "\x1bc~ # " }));
    expect(heard).toEqual([]);
    act(() => parsed?.());
    act(() => last().onmessage?.({ data: "ls" }));
    expect(heard).toEqual(["\x1bc~ # "]);
    act(() => parsed?.());
    expect(heard).toEqual(["\x1bc~ # ", "ls"]);
    parsed = undefined;
    act(() => last().end(1006));
    expect(written.at(-1)).toContain("reconnecting");
    act(() => parsed?.());
    expect(heard).toHaveLength(2);
  });
});

describe("closing the window", () => {
  it("sends the close frame on the open socket", () => {
    mount(windowState());
    act(() => last().open());
    act(() => {
      exposed.api?.sendClose();
    });
    expect(last().sent).toContain(JSON.stringify({ type: "close" }));
  });

  /** The person closes the window: the guard says it, then the window goes. */
  const closeWindow = () => {
    act(() => exposed.api?.sendClose());
    const socket = last();
    act(() => root.unmount());
    root = createRoot(container);
    return socket;
  };
  const list = () => closedShells().map(({ token }) => token);

  it("writes the shell down when no socket is open, and asks for its end", async () => {
    const keep = windowState();
    mount(keep);
    act(() => last().open());
    act(() => last().end(1006));
    closeWindow();
    expect(closedShells()).toEqual([{ desktop: desktopSessionId(), token: keep.value }]);
    await vi.waitFor(() => expect(asked()).toEqual([`DELETE /api/pty/shells/${desktopSessionId()}/${keep.value}`]));
  });

  it("leaves the shell written down when the close was not clean, and asks for its end", async () => {
    const keep = windowState();
    mount(keep);
    act(() => last().open());
    const socket = closeWindow();
    expect(socket.sent.filter((frame) => frame.includes("close"))).toHaveLength(1);
    expect(list()).toEqual([keep.value]);
    expect(asked()).toEqual([]);
    socket.end(1006);
    expect(list()).toEqual([keep.value]);
    await vi.waitFor(() => expect(asked()).toHaveLength(1));
  });

  it("forgets the shell when the server heard the close", () => {
    mount(windowState());
    act(() => last().open());
    const socket = closeWindow();
    expect(list()).toHaveLength(1);
    socket.end(1005);
    expect(list()).toEqual([]);
    expect(asked()).toEqual([]);
  });

  it("writes nothing down for a window that goes without being closed, as in a reload", () => {
    mount(windowState());
    act(() => last().open());
    const socket = last();
    act(() => root.unmount());
    root = createRoot(container);
    socket.end(1006);
    expect(list()).toEqual([]);
  });

  it("asks for the shells written down before, once the next Terminal has a connection", async () => {
    noteClosedShell({ desktop: "desktop-of-one-tab", token: "closed-in-a-tunnel" });
    mount(windowState());
    await vi.advanceTimersByTimeAsync(0);
    expect(asked()).toEqual([]);
    act(() => last().open());
    await vi.waitFor(() => expect(asked()).toEqual(["DELETE /api/pty/shells/desktop-of-one-tab/closed-in-a-tunnel"]));
  });
});
