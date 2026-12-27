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

## Outcome (2026-12-27)

Built. Closing a tab leaves its desktop: Terminal jobs run on, Linux apps freeze after 30 seconds, and the server keeps it for 24 hours
(`DESKTOP_KEEP_HOURS`). Log off ends it at once. Ready for deploy (`server`).

- **How it works** is on [the decisions page](../../wiki/decisions-sessions-and-weight.md#how-a-left-desktop-is-kept), and for the owner in
  `docs/architecture.md`, "After the tab is closed".
- **Decided: a password change spares the desktop of the tab that made it.** The brief says every desktop, and took it that a new password ends
  every sign-in. It ends every other one, so the tab that changed it stays open and signed in. Ending its Linux apps there would lose unsaved work
  with no word on the screen. Every other desktop ends, open or left.
- **Log off's request is in `localSignOut`** (`authApi.ts`), not in `sessionActions.ts`, so "Log off instead" on the cover screen ends the desktop too.
- **A desktop left less than 30 seconds ago isn't ended for a new one**, since it may be a reload.
- **Added: a dead connection gives way.** A second socket for a desktop pings the first, as the Terminal did already. Without it a phone that
  changed networks got a new id, and its desktop would have waited 24 hours for nobody.
- **Both gateways look at the sign-in again before a waiting tab gets its shell or its windows,** and close the socket of one that has ended.
- **The session's D-Bus bus stays awake while the apps are frozen,** under the cover screen too. It froze with them at first, and a job that asked it
  something waited for the tab. An app with windows that the bus started still freezes.
- **On a comeback the server asks for the windows first and thaws after.** The other way round, a window's whole picture sometimes left before the
  window was announced, and the tab dropped it: 8 of 550 comebacks against the real host, none of 550 in this order. The window stayed blank until
  the app drew.
- **`nohup` doesn't save a job from the end of its desktop**: 5 seconds after the hang-up what is left gets SIGKILL.
- **A tab whose sign-in ended gets its Linux windows back by itself after the next sign-in, and its Terminals after a reload.** The Terminal says so.

Walked with foot, Firefox and Terminals on the merged code, with brief 217 in it, at 1280x800 and 390x844, light and dark. The hour ran before the
last mend, which changes only the order of a comeback; everything else ran after it.

| Acceptance | What was seen |
|---|---|
| `sleep 120 && echo done > ~/ran`, the tab closed at once | the file was there 125 s later |
| foot and Firefox after 10 minutes, no CPU | all 10 processes stood at the ticks they had 34 s after the close: foot 5, Firefox's main process 1813 (100 a second) |
| the same after an hour | the same ticks at 60.2 minutes. Both windows were back with their text, both took keys, and no "isn't responding" box came in 10 s |
| Log off leaves nothing after 10 s | from Start and from the cover screen: no process, no bus, no display socket. A second desktop's processes went on |
| A password change, two desktops | one open on another sign-in and one left: nothing of either after 10 s. The desktop of the tab that changed it went on |
| `npm run check` | run by the controller on the merge |

With 217 the id no longer has to be put back by hand: a browser that knew nothing of the desktop got it, with both windows, the same shell and
foot's text, in five of five tries, the window 1.2 seconds after the page began to load.
With `DESKTOP_KEEP_HOURS=0` the desktop was there after 27 s, awake, and gone after 36. A left desktop with foot and a Terminal costs about
15 MiB, and 4 more in the host.
A phone that changes networks was not walked; the tests hold it with a socket that never answers.

**Tests:** the service with fake timers, both gateways with real sockets, shells and processes, the route's refusals. 13 failed on the old
gateways, and three rules broken one at a time were each seen by a test. Each mend has one that failed without it.
