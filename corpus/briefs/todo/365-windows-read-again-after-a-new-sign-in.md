# Brief 365: After a new sign-in the windows read again what they couldn't

**Depends on:** none

**Builder:** Sonnet: one call in one place, with its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When a sign-in ends while a window reads something, the window shows an error. After the person signs in again the
error stays, although the server would answer now. Files kept "Could not load this folder." for over half a minute,
until its window was brought to the front.

From the todo `files-can-keep-an-error-after-an-ended-sign-in`. Seen once in two tries on 2026-12-27, in a walk of the
production build. Its other two points have briefs of their own.

- An ended sign-in puts a cover over the desktop and keeps the windows
  (`apps/core/src/modules/auth/AuthGate.tsx:125`). When the person is signed in again, only the settings are read (the
  effect at line 53).
- Files, the Media Player, most of Settings and other parts of the desktop read through one client,
  `packages/ui/src/queryClient.ts`. It tries a failed read once more after a second and then leaves it, also when the
  browser window gets the focus (lines 7 and 8). Files reads again at its own window's focus
  (`apps/add-ons/file-manager/src/FileManager.tsx:256`). The other apps don't.
- **The todo and the code differ in one point.** It says that the rows stood under the error. In the code the list is
  hidden while there is an error (`apps/add-ons/file-manager/src/FileManager.tsx:1209`). It may have been the folder
  tree on the left.

## Decisions

All settled. None is open.

- **`AuthGate` makes the failed reads again when a sign-in comes back over a desktop that was there.** It is the one
  place that knows both, and every app that reads through the shared client gets it at once.
- **Only reads that ended in an error and that something on the desktop is using.** What was read stays, so a new
  sign-in doesn't send a wave of requests.
- **At once, without waiting for the settings.** The two have nothing to do with each other.
- **Not at a tab's first sign-in and not when the screen cover is lifted.** There nothing had failed for that reason.
- **A read that is still under way is left alone.** It has its own second try.
- **What reads by hand keeps its own way:** the Browser's setup, Storage in Settings, and the apps of the catalog.
- **No word changes.** An error goes away that is no longer true.

## Files you OWN

- `apps/core/src/modules/auth/AuthGate.tsx`, `apps/core/src/modules/auth/AuthGate.test.tsx`
- `apps/add-ons/file-manager/src/FileManager.test.tsx`: one test

## Files you must NOT touch

- `packages/ui/src/queryClient.ts`, `apps/add-ons/file-manager/src/FileManager.tsx`,
  `apps/core/src/modules/auth/store/authStore.ts`, `apps/core/src/lib/axios.ts`

## What to do

1. First find out what the todo saw. Write a test in `FileManager.test.tsx`: a folder is listed, reading it again
   fails twice, and then a read works. Write down in the outcome what stands on the screen after the failure, in the
   list and in the tree. After the read that works, the error is gone and the rows are there.
2. Write the tests in `AuthGate.test.tsx` with the shared client and see them fail:
   - a read in the desktop fails, the session ends, the person signs in again: the read is made once more and its
     answer shows
   - a read that had worked isn't made again
   - neither the first sign-in of the tab nor lifting the screen cover makes a read again
   - after Log off and a new sign-in each read is made once, by the new desktop
3. The call in `AuthGate`.

## Acceptance

- The tests of steps 1 and 2 pass, and `apps/core/src/modules/auth/AuthGate.settings.test.tsx` passes unchanged.
- In the dev container a Files window is open. The session's cookie is deleted while the folder is read, so that the
  error shows. After a new sign-in the rows are back without a click in the window. The same with Settings open at
  Linux apps.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
