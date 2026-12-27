# Brief 335: A note's attached pictures come back after a reload

**Depends on:** brief 322, in `done/`.

**Builder:** Opus: it decides who may write into a folder.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from [the todo that brief 322 left](../../todos/a-notes-assets-folder-doesnt-come-back.md), after
the owner's yes of the same day. Stored data stays as it is, and nothing a person sees changes except what this brief
names. The code was read before filing. Line numbers are from that day.

## Context

Since brief 322 a Notepad window that comes back after a reload, or in the next tab, has the folder of its note again,
to read: a picture that lies beside the note shows. The pictures that Notepad attached itself lie in `assets/` beside
the note. That folder is a grant of its own (`assets`), made when the desktop opens the note
(`apps/backend/src/modules/files/grants.controller.ts:164-171`), and `POST /api/files/grants/again` gives back only the
newest `listing` (`grants.controller.ts:175-183`, `newestListing` in
`apps/backend/src/modules/app-identity/file-grants.service.ts:137`). So after a reload the attached pictures stay
empty, and attaching a new one is refused until the note is opened from Files again. Read in the code, not seen.

## Decisions

All settled. None is open.

- **The window gets back what it had** (the owner, 2026-12-27, asked "should Notepad also get back the folder of
  pictures it attached to a note itself?", with the note that this folder also lets Notepad add files). Reading the
  attached pictures and attaching a new one both work again after a reload and in the next tab.
- **The same call does it.** `POST /api/files/grants/again` also gives the new window the newest `assets` grant that
  the old id held for that app. The page names no path and no kind: the server's own row decides, as in brief 322.
- **The checks of the first grant hold again.** The folder is still there and is a real folder, not a link (`lstat`,
  as at `grants.controller.ts:164`), and no other app owns the note's folder or its `assets/` (`ownedByAnother`, as at
  line 168). If one of them fails, the `assets` grant is left out and the `listing` still comes back.
- **Only with its `listing`.** An `assets` row is given back only when it lies directly under the folder that the same
  call gives back as the `listing`. An `assets` row without that folder gives nothing.
- **Only the newest, and only within the grants' age** (`GRANT_MAX_AGE_MS`), as for the `listing`.
- **Only the user's own call,** as today: a call with an app's token is refused with 403. Nothing changes there.
- **No app's code changes,** and no manifest: Notepad has `attachesUnderAssets` already. Image Viewer and Media Player
  never held an `assets` grant, so nothing comes back for them.
- **Stored data stays as it is.** No migration. One row is added for the new window, and no row is changed or
  removed.

## Files you OWN

- `apps/backend/src/modules/files/grants.controller.ts`,
  `apps/backend/src/modules/app-identity/file-grants.service.ts` with its spec,
  `apps/backend/test/file-grants.e2e-spec.ts`
- `corpus/wiki/decisions-sessions-and-weight.md`: one sentence beside brief 322's decision
- `corpus/todos/a-notes-assets-folder-doesnt-come-back.md`: closed by this brief

## Files you must NOT touch

- `apps/add-ons/notepad/`, `apps/core/src/system/fileGrants.ts`, `packages/ui/`, `apps/backend/src/db/`

## What to do

1. Write the tests and see them fail: an `assets` row of the old id comes back for the new id; none comes back when
   `assets` is now a link, when another app owns the folder, when the row is older than the grants' age, when it
   doesn't lie under the folder given back, and for a call with an app's token.
2. Give the `assets` grant back in the same call, after the `listing`.
3. Walk it: a note with an attached picture, a reload, then attach one more.

## Acceptance

- The new tests fail on today's code and pass after the change. The existing tests of the two files pass unchanged.
- In the dev container: a note with a picture that Notepad attached shows it after a reload and in a new tab, at
  1280x800 and at 390x844. Attaching another picture then works, and the file is in `assets/` on the disk.
- A folder beside the note's still answers 403 after the reload.
- On a throwaway copy of a home: the rows of `file_grants` from before are the same after, and one `assets` row is
  added.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
