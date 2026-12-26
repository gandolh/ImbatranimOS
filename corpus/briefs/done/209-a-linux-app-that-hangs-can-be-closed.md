# Brief 209: A Linux app that hangs can be closed

**Depends on:** nothing. Not beside 202, 203, 206, 210, 211 or 212, which change the same host files.

**Builder:** Opus: the host, the protocol and a signal that ends a process.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

× on a Linux window asks the app to close, and the app decides. That is right for an app that wants to ask about unsaved
work, and useless for one that hangs: nothing happens, the owner is told nothing, and the way out is System Monitor.

Wayland has a question for this. The host sends `ping`, and a live app answers `pong`. Hyprland pings and offers a
"not responding" dialog; our host never asks. The way to end a process exists too: `POST /api/system/processes/:pid/kill`
takes a signal, checks that the process is the desktop user's own, and logs it. System Monitor uses it.

## Decisions

All settled. None is open.

- **The host asks only when the owner presses ×** (planner), never on a timer, so it still uses no CPU at rest.
- **Five seconds** (planner). No `pong` by then, with the window still there and the session not frozen, and the host
  sends `responding` with `false`. A late `pong` sends `true`, which closes the dialog. An app that answers is left
  alone, however long it takes: it may be asking about unsaved work.
- **The dialog:** "<App> isn't responding", and under it "You can wait, or force it to quit. Unsaved work in it is lost."
  The buttons are Wait and Force quit. After Wait, the next × asks again.
- **Force quit is `SIGKILL` to the window's one process,** by the existing route. `toplevel_created` and
  `toplevel_updated` gain `pid`, 0 when the host doesn't know it. The backend gets no new route.
- **"Force quit…" in every Linux window's taskbar menu,** below Close, with a question first (planner). An X11 app gets
  no ping, because that would mean changing the vendored smithay, so this is its way out. The row is missing when `pid`
  is 0.
- **Accepted:** a minimised app that waits for a frame can look hung when it is closed from the taskbar. The dialog only
  asks.
- **One process can own several windows** (Firefox does). The question says so when it does: "This closes its 3 windows."

## Files you OWN

- `apps/wayland-host/src/`: `session.rs`, `protocol.rs`, `main.rs`, `session/x11.rs`; `PROTOCOL.md`;
  `protocol-fixtures/`; a new end-to-end test in `tests/`
- `apps/backend/src/modules/wayland/wayland.protocol.ts` and its spec
- `apps/core/src/modules/linux-windows/` (the message, the dialog), `taskMenu.ts` and `TaskbarContextMenu.tsx`
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/wiki/decisions-linux-apps-built.md`, `corpus/log.md`

## Files you must NOT touch

- `vendor/smithay/`. The kill route and its checks. `hello`'s version stays: an older tab ignores what it doesn't know.

## What to do

1. The protocol in one commit, its four places together: `responding` and `pid`.
2. The host: `send_ping` on `close`, the 5 s timer, `client_pong`. A second × while a ping is out sends no second ping.
   A window that goes, a session that is frozen or closed: the timer is dropped.
3. The tab: the dialog with `ConfirmDialog` from `packages/ui`, one per app, closed by `true` or by the window going.
4. The taskbar row, with its question.

## Acceptance

- The end-to-end test, with the hand-written client: one that never answers brings `responding: false` after 5 s and not
  before; one that answers late brings `true`; one that answers at once brings nothing.
- In the dev container: stop a foot terminal with `kill -STOP`, press ×, and Force quit removes it. Then the same with an
  X11 app by its taskbar menu. A live editor with unsaved text shows its own question and never ours.
- With no window open the host uses no CPU: 0 ms over 20 s.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built, 1.827.0. × on a Linux window asks the app whether it still answers, and after 5 s without an answer the desktop offers Wait and Force
quit. Ready for deploy (`server`).

- **How it works** is on [the decisions page](../../wiki/decisions-linux-apps-built.md#a-linux-app-that-hangs-is-ended-only-by-the-owner) and in
  the host's `PROTOCOL.md`, under `responding`.
- **After Wait the next × brings the dialog at once.** The host's question of the first press is still out, and smithay keeps one per app, so a
  second five seconds would tell nothing new. In the walk it came after 156 ms.
- **A second window of an app that hangs** is told of at once too. The tab still shows one question for an app.
- **The words of the taskbar menu's question** are "Force quit Foot?" and "Unsaved work in it is lost.", with Cancel and Force quit. A process that
  is gone already says nothing; any other refusal of the kill route shows as a notification.
- **An X11 app's process** is what the app writes on its window (`_NET_WM_PID`). An app that leaves it out has no row.
- **A new option of the host, `--answer-limit-ms`,** is for its own tests, which wait half a second. The five seconds are asserted as a constant.
- **Walked in the dev container** at 1280x800 and 390x844, in light and dark. Two foot terminals were stopped with `kill -STOP`: the dialog came
  5.06 s after ×, one went on with `kill -CONT` and its dialog closed by itself, the other was gone after Force quit. xterm (X11), stopped too, got
  no dialog in 7 s and was ended from its taskbar menu. Mousepad with unsaved text showed its own "Save Changes", and 8 s later nothing of ours.
- **At rest:** 0 ms of CPU in the host over 20 s with no window open, three times.
- **Tests:** the host's eight end-to-end cases, eleven rules broken once in the host and eleven in the tab, each seen by a test.
