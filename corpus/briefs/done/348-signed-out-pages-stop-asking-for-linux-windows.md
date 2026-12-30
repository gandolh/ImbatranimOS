# Brief 348: A signed-out page stops asking for its Linux windows

**Depends on:** none

**Builder:** Sonnet: one condition before a retry, with tests on a stand-in socket.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

After a restore signs a page out, the page keeps trying to open its Linux windows behind the sign-in screen. It does
so about every 33 seconds, for as long as it is open, and each try writes a warning into the server's log. It will
wait until somebody signs in, and then connect at once.

From the todo `what-the-briefs-of-2026-12-28-left`. Seen in the walk of the built image. The desktop stays mounted
under the sign-in screen once it has been there, so the connection isn't stopped. `scheduleReconnect`
(`apps/core/src/modules/linux-windows/connection.ts:383`) sets the next try and never looks at the sign-in. The server
refuses the socket and logs "Rejected an unauthorized Linux windows upgrade"
(`apps/backend/src/modules/wayland/wayland.gateway.ts:198`).

## Decisions

All settled. None is open.

- **"Signed out" means that the desktop was signed in and isn't any more:** the second half of `isShellSuspended`
  (`apps/core/src/modules/auth/store/authStore.ts:73`). It gets a small function of its own there, which
  `isShellSuspended` uses.
- **A locked desktop doesn't wait.** Its sign-in is still good and its Linux apps run on. If its connection drops, it
  has to come back as it does today, or the server would end those apps.
- **The question is asked when a try is due, not when the socket closes.** A page often learns of its sign-out a
  moment after the socket is gone.
- **The next sign-in ends the wait:** one try at once, and the pauses between tries start again from the shortest.
- **A page that hasn't learnt that it is signed out tries as today.** Any refused call tells it
  (`apps/core/src/modules/auth/AuthGate.tsx:112`).
- **An open socket is left alone,** since the server closes those it no longer accepts.
- **The server's warning stays.** It is right about a stranger's try.

## Files you OWN

- `apps/core/src/modules/linux-windows/connection.ts`, `apps/core/src/modules/linux-windows/connection.test.ts`
- `apps/core/src/modules/auth/store/authStore.ts`

## Files you must NOT touch

- `apps/backend/`, `apps/core/src/modules/linux-windows/LinuxWindowsService.tsx`,
  `apps/core/src/modules/auth/AuthGate.tsx`

## What to do

1. Tests in `apps/core/src/modules/linux-windows/connection.test.ts` with fake timers, seen to fail: the socket
   closes, the page is signed out, and in five minutes no new socket is made. Then a sign-in, and one is made at once.
2. Tests for what stays: a locked desktop whose socket closes tries again in the same steps as today, and `stop`
   during the wait leaves no timer and no later try.
3. The condition, and the end of the wait in the subscription to the sign-in that is there (`connection.ts:284`).

## Acceptance

- The new tests pass, and the others in the file pass unchanged.
- In the dev container: open a Linux app, end the session on the server, and wait two minutes on the sign-in screen.
  The server's log gets no new warning after the page has learnt of the sign-out. Sign in, and a Linux app opens its
  window without a reload.
- With the desktop locked, a cut connection comes back while it is still locked.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided. `isSignedOut` in `authStore.ts` is asked when a try is due, and the next sign-in makes one try at once
when there is no socket, with the pauses from the shortest again. Deploy step: `server`, the owner's.

- **Tests** on a stand-in socket with fake timers. The three about the wait were seen to fail without the fix. The locked
  one was seen to fail with `isShellSuspended` in the condition's place. One more than the brief names: a sign-in that
  comes before the try is due makes one socket, not two.
- **The walk** was native, not in the dev container, which can't be built here: the built desktop, backend and Wayland
  host as an ordinary user, in Chrome at 1280x800, with `foot` started from the Terminal. The session's row was deleted in
  the database and the sign-in screen came 8 seconds later. In the next 125 seconds there was no new socket and no new
  warning. After the sign-in a socket opened within 1.5 seconds, the first window was back and a second app opened its
  window in the same page, with no reload. With the screen covered, the cut connection was back within a second and the
  screen stayed covered. An upgrade with no sign-in, made at the end, did reach the log as a warning.

Checks: `check:fast`, `format:check`, `check:conventions`, `bash corpus/lint.sh`, and the tests of
`modules/linux-windows` and `modules/auth` (256). The full gate was the controller's.

Not checked here: the dev container and the built image. Owner step: after the deploy, open a Linux app, sign the desktop
out from the server's side (delete the row in `local_session`), wait two minutes on the sign-in screen and see no new
"Rejected an unauthorized Linux windows upgrade" in `docker logs`; sign in and open a Linux app.
