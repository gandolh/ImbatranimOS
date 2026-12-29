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
