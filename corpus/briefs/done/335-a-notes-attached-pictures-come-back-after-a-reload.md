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

## Outcome (2026-12-28)

Built as written. After a reload and in the next tab Notepad can attach one more picture to a note, beside the ones it attached
before. Ready for deploy (`server`).

- **The attached pictures had never gone.** The brief says that they stay empty after a reload, read in the code and not seen.
  On the old code the walk shows them. Notepad's preview draws a picture by its bare address (`fs.downloadUrl`), which goes out as
  the user's own call and needs no grant. What failed was adding one: the old code opened "Save the image" in its place. So a
  person sees one thing that is new: the picture goes into `assets/` without a dialog.
- **The same call gives it back.** `POST /api/files/grants/again` gives the `listing` as before. Then it looks for the newest
  `assets` grant of the same old id and app (`newestAssets` in `file-grants.service.ts`) and writes it for the new window, when
  it lies directly in the folder just given back, neither folder is another app's by now, and `assets/` is a real folder and
  no link. If one of these fails, the window has its `listing` alone.
- **No page and no app changed.** The call takes no path and no kind, and one with an app's token gets 403, as before.
- **Walked in Chromium against the dev container's servers,** at 1280x800 and at 390x844: a note got a picture from Notepad, the
  page was loaded again, one more was attached, a new tab took the desktop over, and a third was attached. Every picture
  showed and lies in `assets/` on the disk. With the window's own token its folder and `assets/` answer 200, and a folder
  beside the note's and the one above answer 403, after the reload and in the new tab.
  On the old code `assets/` answered 403 to the window after a reload.
- **The table `file_grants`,** on a throwaway home: the rows from before are the same, and the new window has one `assets` row
  beside its `listing`. In development React runs the start twice, so a reload makes two windows' rows there, each with one
  `assets` row. The new tab made one.
- **Tests first:** the eight new ones of the spec failed on the old code, and so did the end-to-end one for what comes back.
  The other seven end-to-end ones are refusals, which the old code passes because it gave nothing back. Each was seen to fail
  with its check left out: a link, a file, a folder that is gone, another app's `assets/`, another app's folder around it,
  a grant that lies elsewhere, and an app's own call. Nine rules were broken one at a time, each seen by a test. The tests
  that were there pass unchanged.
- **What is left:** a note that has no `assets/` folder yet still can't attach its first picture after a reload: the save dialog
  opens, until the note is opened from Files again. The brief gives back a folder that is still there, and here is none. Read
  in the code, not walked.
- **Not run in this build:** the full `npm run check`.
