# Brief 344: Files says that a pasted name is taken, and an upload below a file is refused

**Depends on:** none

**Builder:** Opus: it touches the check that keeps every path inside the home.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

A paste where the name is taken says only that it failed, though the server gave the reason. Files will say that the
name exists, in the words it has for a rename. And a path that goes through a plain file, as if it were a folder, will
be refused properly where the server now fails with a 500.

From the todo `what-the-briefs-of-2026-12-28-left`, two items.

**The paste.** `paste` keeps which entries failed and drops why
(`apps/add-ons/file-manager/src/hooks/useFileClipboard.ts:28-47`), so the line is 'Could not paste "a.txt".'
(`apps/add-ons/file-manager/src/lib/pasteBatch.ts:14`). The server answers 400 with "Destination already exists"
(`apps/backend/src/modules/files/files.service.ts:1043`, `:1071`, `:1082`). Seen in the walk of the built image.

**The path.** `realpathAllowingMissing` walks up from a missing name only on `ENOENT` (`:270-289`). Below a plain file
the system says `ENOTDIR`, which goes out as a 500, before the check of what an app may do. `makeFolders` (`:137`)
already turns `ENOTDIR` into "Not a folder", but is never reached. Read in the code.

## Decisions

All settled. None is open.

- **For one entry whose name is taken the line is `"a.txt" already exists here.`,** word for word as a rename says it
  (`apps/add-ons/file-manager/src/FileManager.tsx:482`), for a copy and for a move, a file and a folder. A cut entry
  stays on the clipboard, as today.
- **Only when that is the reason.** Every other failure of one entry keeps "Could not paste" or "Could not move", and
  several entries keep "Could not paste 2 of 3 items."
- **The reason is the server's message,** read with `errorMessage`
  (`apps/add-ons/file-manager/src/api/archiveApi.ts:41`). The folder's listing can be older than the paste. The status
  stays 400, because installed apps use the same call.
- **The walk up goes on for `ENOTDIR` too,** as the app data's own copy of that function does
  (`apps/backend/src/modules/app-data/app-data.service.ts:490`). The check that the result lies inside the root stays
  as it is, so a link to a file outside is still refused.
- **The user then gets 400 "Not a folder" for an upload and a new folder, and an app without a grant gets 403.**
- **Listing a path below a plain file answers 400 "Not a directory",** as listing the file itself does (`:508`), and
  not 404. The save dialog takes a 404 as "no file is in the way"
  (`apps/core/src/shared/components/files/FilePicker.tsx:300`), and would hand an app a path that can't be saved.
- **Reading or deleting such a path answers 404,** as for any name that isn't there.

## Files you OWN

- `apps/add-ons/file-manager/src/hooks/useFileClipboard.ts`, `apps/add-ons/file-manager/src/lib/pasteBatch.ts`,
  `apps/add-ons/file-manager/src/lib/pasteBatch.test.ts`, `apps/add-ons/file-manager/src/FileManager.test.tsx`
- `apps/backend/src/modules/files/files.service.ts` (`realpathAllowingMissing` and `list`),
  `apps/backend/src/modules/files/files.names.spec.ts`, `apps/backend/test/files.e2e-spec.ts`,
  `apps/backend/test/file-grants.e2e-spec.ts`

## Files you must NOT touch

- `apps/add-ons/file-manager/src/FileManager.tsx`, `apps/core/`, `packages/ui/`, `apps/backend/src/modules/app-data/`

## What to do

1. Tests in `apps/add-ons/file-manager/src/lib/pasteBatch.test.ts`, seen to fail: a taken name for a copy and for a
   move, another reason, and several entries of which one is taken. One test in "the clipboard two windows of Files
   share".
2. The reason goes from the hook to `pasteFailureMessage`.
3. Backend tests, seen to fail: an upload, a write, a new folder, a move, a copy, a listing, a read and a delete of a
   path below a plain file, one and two levels down. The upload also as an app without a grant, and as one that was
   given the file itself.
4. A test that a path below a link to a file outside the home is refused as a way out. Then the two changes in the
   service.

## Acceptance

- In the dev container, copy a file and paste it into a folder that has the name: the line is `"…" already exists
  here.`, at 1280x800 and at 390x844. Cut does the same and keeps the file on the clipboard.
- No call on a path below a plain file answers 500, and none makes or changes anything.
- In the save dialog a name below a plain file still says "Could not read that folder."
- The other tests of these files pass unchanged.
- `npm run check` exits 0. Deploy step: `all`, the owner's.

## Outcome (2026-12-30)

Built as decided. `pasteFailureMessage` takes the server's reason from the hook. `realpathAllowingMissing` walks up on
`ENOTDIR` too, and `list` answers 400 "Not a directory" below a plain file. Deploy step: `all`, the owner's.

- **Two archive calls, beyond the files the brief names** (the controller's ruling). Compress and extract with their
  `dest` below a plain file answered 500 from their own `mkdir`. Both now make the folder with `makeFolders`, which
  hands back the first folder it made, and answer 400 "Not a folder". A lone compressed file already answered 400.
- **Sizes.** The folder's size below a plain file is a 404, and a search there answers 200 with no items.
- **The walk** was native, not in the dev container, which can't be built here (Docker Hub is refused): the built
  desktop and backend as an ordinary user, in Chrome at 1280x800 and at 390x844 (touch, emulated). A file and a folder,
  copied and cut, then pasted where the name was taken: the line was `"a.txt" already exists here.` (or `"Work"`), a cut
  stayed on the clipboard, and no file came or went. On the phone the copy and the cut came from a long press.
- **The save dialog**, at 1280x800: `plain.txt/x` and `plain.txt/a/x` said "Could not read that folder." and made
  nothing. Not walked at phone width.
- **The calls** of the files, archive and git routes were sent to the running server for both depths, before the
  archive fix; the fix is covered by `archive.service.spec.ts`, not walked again.

Checks: `check:fast`, `format:check`, `check:conventions`, `bash corpus/lint.sh`, Jest on `src/modules/files` and
`src/modules/archive` (1221 tests), the two e2e specs (61 tests), and Vitest on `pasteBatch.test.ts` and `FileManager.test.tsx` (65 tests). The new
tests were seen to fail before the change. The full gate was the controller's.

Not checked here: the dev container, the built image and a real phone. Owner step: after the deploy, copy a file on the
phone and paste it into a folder that has the name.
