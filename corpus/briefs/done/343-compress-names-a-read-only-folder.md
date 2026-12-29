# Brief 343: Making an archive in a read-only folder says so

**Depends on:** none

**Builder:** Sonnet: a sentence that is there, used in one more place, with tests for both tar programs.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

Files can't make an archive in a folder that is read-only, and says "Internal server error". Extract has a sentence
for the same case. Compress will say it too, and the folder will always have the name that the person chose.

From the todo `what-the-briefs-of-2026-12-28-left`, two items. `compress` makes the folder and writes the archive with
nothing around either step (`apps/backend/src/modules/archive/archive.service.ts:1399`, `:1442`, `:1485`), so the
system's error goes out as a 500. Files shows what the server says after "Could not create"
(`apps/add-ons/file-manager/src/FileManager.tsx:666`). Extract's sentence is `The folder "…" is read-only, so nothing
could be put into it.`, made in `readOnlyFolder` (`:525-538`). Read in the code, not run.

The second item: a single compressed file is unpacked in the real folder (`:1123-1126`), so for a chosen folder that
is a link the sentence names the link's target. A zip and a tar name the link. No test holds either.

## Decisions

All settled. None is open.

- **The same sentence and the same 409,** "Your home folder" for the home among them. The person reads it after "Could
  not create a.zip:", in the line that is there.
- **The folder is asked before anything is written:** after the `mkdir`, when no file has the archive's name yet and
  the server may not write into the folder. `tar` answers only with an exit code and words of its own, so its failure
  can't be read afterwards. One check serves both formats.
- **A failed `mkdir` goes through `readOnlyFolder`,** which names the folder that refused when a folder in the path is
  missing.
- **A folder that nobody may enter isn't called read-only,** as for Extract.
- **A single file names the folder as it was chosen,** as a zip does. A link to the home stays "Your home folder".
- **Nothing is left behind, and nothing is packed,** when the folder refuses.
- **Everything else in Compress stays,** its limits, its links and its other errors.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts`,
  `apps/backend/src/modules/archive/archive.read-only-folders.spec.ts`

## Files you must NOT touch

- `apps/add-ons/file-manager/`, `apps/backend/src/modules/files/`, `apps/backend/src/modules/archive/zip-writer.ts`

## What to do

1. Tests in "a folder that refuses what is put into it", which runs with both tar programs, seen to fail: a zip and a
   `tar.gz` made in a 0555 folder, the same two levels below it, and in the home itself. A folder with 0666, which
   nobody can enter, keeps its error of today.
2. Tests for a chosen folder that is a link to a read-only one: unpacking each of the three kinds, and making each of
   the two.
3. The check in `compress`, and the chosen name in `extractLone`.

## Acceptance

- Each case in a read-only folder says the sentence with the right name and status 409, and the home is as it was
  before.
- The error itself is in the log once, as for Extract.
- The other tests of `apps/backend/src/modules/archive/` pass unchanged.
- In the dev container: Files in a folder made read-only in a Terminal, Compress on a file in it. The line reads
  'Could not create …: The folder "…" is read-only, so nothing could be put into it.'
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-29)

Built as decided. Ready for deploy (`server`). `compress` in `archive.service.ts` asks the folder after its `mkdir`, before either format begins. The
sentence has one maker for Extract and Compress, `saysReadOnly`.

| Acceptance | Evidence |
|---|---|
| Each case in a read-only folder says the sentence with the right name and status 409, and the home is as it was | `archive.read-only-folders.spec.ts`, a zip and a `tar.gz` each: in the folder, in a new one two levels below it, in the home, in the home through a link, and in a link to the folder. The three kinds of Extract into a link too. Each compares the whole home before and after, by names, modes and contents. The status is asked in the first two |
| The error is in the log once | The same spec, for an archive in the folder itself |
| The other tests of the archive folder pass unchanged | The whole folder, 515 tests in 13 files, with GNU `tar` and `xz` first in `PATH`. The specs take busybox's `tar` as their second program |
| Files in the dev container | In the log, with the browser run of briefs 343 and 347 |
| `npm run check` exits 0 | Prettier, ESLint and the type check exit 0. The whole check wasn't run here: once for the whole batch, on the merged main |

**Tests first.** On the old code these failed, with busybox's `tar`: the single file unpacked into a link, and each of the four cases of making an
archive, for both formats. The rest hold what stays: a folder that nobody may enter keeps the system's error, and an archive that is there already
is made anew, also in a read-only folder. All 122 pass with busybox's `tar` and with GNU's.

**It was worse than "Internal server error" for a zip.** The zip's file couldn't be opened, and nothing listened to that error, so it ended the
server. Now the folder is asked before the file is opened. The same end is still there when a zip can't be written for another reason, a
full disk or an archive of that name that is itself read-only: `zip-writer.ts` wasn't this brief's.
