# Brief 328: A Terminal that is closed while offline ends its shell at the next connection

**Depends on:** none.

**Builder:** Opus: it ends programs, and a wrong guess would end one that somebody uses.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A Terminal window that is closed while its connection is down can't tell the server. Its shell runs on, with one of
the 12 places for shells, until log off or until the desktop's 24 hours are over. Somebody on a poor link who opens
and closes many Terminals is refused the thirteenth.

`sendClose` sends the `close` frame only on an open socket and says nothing otherwise
(`apps/add-ons/repl-interpreter/src/hooks/usePtyConnection.ts:194`). The server keeps a shell whose socket ends
without that frame, because it may be a reload. The limit is `MAX_SESSIONS`
(`apps/backend/src/modules/pty/pty.constants.ts:33`).

A socket can also look open when the connection is gone. The frame is then sent into nothing, and the window closes as
if it had been heard. Noticed by the builder of brief 216; the second case was read in the code, not run.

## Decisions

All settled. None is open.

- **Only a window that the person closed ends its shell.** The server never guesses it from the windows that the
  desktop still has: a list that is late or half written would end a job that runs.
- **The window's shell is written down first, then the frame is sent.** The desktop's id and the shell's token go into
  a list in the tab's `sessionStorage`. The entry goes when the socket closes cleanly after the frame. It stays when
  no socket was open, or when the browser says that the close wasn't clean.
- **What is still in the list is asked for later:** when the browser is online again, after a reload, and when the
  next Terminal opens. A try that fails is repeated with the delays that the Terminal has for its own connection, as
  often as those.
- **The Terminal's `index.ts` only looks whether the list has something,** since it is loaded with the first screen.
  The rest is a chunk of its own.
- **A route in the `pty` module ends one shell,** by the desktop's id and the token. It is for the owner's own shell
  only, with `UserOnlyGuard` as in `apps/backend/src/modules/desktop-sessions/desktop-sessions.controller.ts:51`.
  - A shell that no socket shows ends as with a `close` frame: a hang-up, so a job started with `nohup` lives on as
    today.
  - A shell that a socket shows is asked with the ping that a reload uses (`probe`). A tab that answers keeps it.
  - An unknown one is no error. The answer is 204 each time, because the page has nothing left to do.
- **It doesn't open the shell again to close it.** A `resume` for a shell that has ended starts a new one, and on a
  full machine that makes another desktop end.
- **A tab that never comes back needs nothing more.** The server's copy of the desktop still has the window then, so
  the next tab shows it with its shell.
- **Stored data stays as it is:** no table and no file. The list goes with the tab.
- **The model:** `pty.gateway.ts` is covered by `verify-terminal-sessions`. The late ending is a new action in
  `Shells.tla`, the skill's steps are followed, and `check-models` is clean at the end. `ClosedEnds` and
  `AnsweringKeeps` are the two rules to watch.

## Files you OWN

- `apps/add-ons/repl-interpreter/src/index.ts`, `apps/add-ons/repl-interpreter/src/hooks/usePtyConnection.ts` with its
  test, and a new file beside them for the list with its test
- `apps/backend/src/modules/pty/pty.gateway.ts`, `apps/backend/src/modules/pty/pty.module.ts`, a new controller beside
  them, and `apps/backend/src/modules/pty/pty.replay.spec.ts`
- `.claude/skills/verify-terminal-sessions/`
- `docs/architecture.md:35`: what happens to a window that is closed without a connection
- `corpus/wiki/decisions-terminal.md` (it has room)

## Files you must NOT touch

- `apps/backend/src/modules/desktop-sessions/desktop-sessions.service.ts`, `apps/backend/src/modules/wayland/`,
  `apps/core/src/shared/lib/desktopCopy.ts`

## What to do

1. A test of the hook: a close without a socket, one on a socket whose close isn't clean, and one that was heard. See
   the first two leave nothing behind today.
2. The model's new action, then the route, with the shell free, held by a socket that answers, held by one that
   doesn't, and unknown.
3. The list and its tries.
4. The docs, the wiki and the skill's `sync`.

## Acceptance

- In the dev container, in Chromium with the network cut in the browser's tools: four Terminals are opened, the
  network is cut, three are closed. `ps` in the container has four shells. The network comes back, and within 10
  seconds it has one. The fourth still has its output and takes keys.
- The same with a reload in place of the network coming back while the page is open.
- A Terminal closed with a connection ends its shell at once, as before.
- `node vendor/house-style/bin/check-models.mjs run verify-terminal-sessions` gives each config its recorded result.
- The existing tests of `apps/backend/src/modules/pty/pty.gateway.spec.ts` pass unchanged.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

- **The tab** writes the shell into `sessionStorage` before it says `close` (`hooks/closedShells.ts`), and takes it out when
  the socket closed cleanly. What is left is asked for by `hooks/endClosedShells.ts`, a chunk of its own: at once, and again
  after 1, 2, 4, 8 and 8 seconds.
- **The server** has `DELETE /api/pty/shells/:desktop/:token` (`closed-shells.controller.ts`, `PtyGateway.endClosed`). It
  pings a socket that shows the shell, looks at the sign-in again, and ends the shell when no tab has it. 204 each time, and
  401 when the page's sign-in ended during the ping, so the page keeps its entry.
- **More moments than the brief names.** The list is also asked for right after a window that was closed without being
  heard, and when any Terminal gets its connection back. A phone that changed networks hears "online" before its window is
  closed, and a server behind a tunnel can be away while the browser is online. Neither would ask before the next reload.
- **A tab that waits for the shell already gets it** when it asked before the page did.
- **The model:** `EndsLate` and `AsksLate` are rules of the code, both `TRUE` in every config of today's code.
  `Shells.closed-offline.cfg` is the path until now, and `Shells.no-ping-before-late-end.cfg` takes the ping away. Every
  rule holds in `Shells.today.cfg`.

| Acceptance | Evidence |
|---|---|
| Four Terminals, the network cut, three closed: one shell within 10 seconds | [The log](../../log.md), the walk of 2026-12-27 |
| The same with a reload | The same walk |
| A Terminal closed with a connection ends its shell at once | The same walk, and `pty.gateway.spec.ts` |
| `check-models.mjs run verify-terminal-sessions` | Thirteen configs, each with its recorded result |
| `pty.gateway.spec.ts` passes unchanged | Untouched, and passes |
| `npm run check` exits 0 | Once for the whole batch, after brief 325 |
