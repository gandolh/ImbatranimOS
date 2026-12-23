# Brief 216: A desktop keeps running when its tab goes

**Depends on:** nothing. Not beside 209 or 221, which change the same gateway. First of four: 217, 218 and 219 build
on it.

**Builder:** Opus: processes that outlive their viewer, and a sign-out that must still end them.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 at the owner's word: "I think we should have some persistence layer, as most as it is reasonable to
implement it". Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

A closed tab ends everything it ran 30 seconds later: the Linux apps (`WAYLAND_GRACE_MS`,
`apps/backend/src/modules/wayland/wayland.constants.ts:52`) and the Terminal's shells (`DETACH_MS`,
`apps/backend/src/modules/pty/pty.constants.ts:49`). Close the laptop during a build and the build is gone.

That was decided on purpose, on 2026-08-06 and 2026-10-23, to keep forgotten apps from holding a small server's
memory. [decisions-sessions-and-weight.md](../../wiki/decisions-sessions-and-weight.md) revises it.

Most of the mechanism exists. A shell without a socket is still read into its last 256 KiB, and a tab that comes back
gets it. The host keeps a session's windows and draws them again on `resync`. What stands in the way is the 30
seconds, and that a shell's key holds the sign-in (`shellKey`, `pty.gateway.ts:302`), so another device could never
have it.

## Decisions

All settled. None is open.

- **Closing the tab leaves the desktop; logging off ends it.** This is what closing a laptop and logging off mean on
  other systems, and what `tmux` does.
- **Kept for 24 hours** after the last tab left (planner), set by `DESKTOP_KEEP_HOURS`. `0` gives today's 30 seconds.
- **Terminal shells keep running,** with their jobs. A build finishes.
- **Linux apps freeze 30 seconds after the tab left** (planner), with the same SIGSTOP the cover screen uses, and wake
  when a tab is back. Nobody can see or hear them, and a frozen app costs no CPU. That includes one that plays or
  downloads. The rule is one line: what has a window freezes (`groupsOf`, `wayland.gateway.ts`), everything else runs.
- **One owner, so the sign-in leaves the key.** A shell is found by its desktop session and its token, both random and
  known only to a signed-in tab. A sign-in that expires or is ended closes its sockets, as today, and the desktop
  waits for the next sign-in.
- **These end every desktop at once:** a password change and a restore of a backup, which end every sign-in today
  (`revokeAll`, `local-identity.service.ts:174`).
- **Logging off tells the server** (planner). Today `logOff()` only clears the tab
  (`apps/core/src/shared/components/power/sessionActions.ts`) and the processes die by timeout. It now sends the
  desktop's id to be ended before it signs out.
- **When the machine is full** (planner): a new desktop or shell that would pass `MAX_WAYLAND_SESSIONS` (8) or
  `MAX_SESSIONS` (12) first ends the desktop that was left the longest ago. An open one is never ended for a new one.
- **Nothing survives a restart of the server.** Processes can't, and freezing them to disk isn't worth its trouble.
  What was open can: that is 217 and 218.

## Files you OWN

- `apps/backend/src/modules/pty/` and `apps/backend/src/modules/wayland/`, with their specs
- A small shared service in a new `apps/backend/src/modules/desktop-sessions/`: the list of desktops, when each was
  left, and `end(id)`. 217 adds to it
- `sessionActions.ts` and its test, `apps/backend/src/config/env.schema.ts`
- `docs/architecture.md`, `infrastructure/README.md` (the new setting), `corpus/wiki/os-layering.md`, `corpus/log.md`

## Files you must NOT touch

- `apps/wayland-host/`, the desktop's window store, the cover screen

## What to do

1. Tests first, with fake timers: left and found again after 23 hours, ended after 24, `0`, log off, a password
   change, the full machine with an open and a left desktop, a sign-in that expired meanwhile.
2. Build the service and move both timers to it.
3. Check in the dev container that a frozen app wakes, draws and takes keys after an hour.

## Acceptance

- `sleep 120 && echo done > ~/ran` typed in a Terminal, the tab closed at once: the file is there.
- foot and Firefox, the tab closed for 10 minutes and its id put back by hand: both windows return with their content,
  and their processes used no CPU in between.
- Logging off leaves no process of that desktop after 10 seconds. A password change does the same for two desktops.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
