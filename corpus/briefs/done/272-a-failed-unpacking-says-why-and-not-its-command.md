# Brief 272: A failed unpacking says why, not which command ran

**Depends on:** none. Not beside another brief that changes the restore.

**Builder:** Sonnet: errors of one program turned into sentences the app already has.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When unpacking fails, a person reads a raw command with paths, a wrong reason, or "Internal server error". A full disk
is the likely case, above all in a restore, which writes a second copy of the home.

`tar` is another program, so its failure has no error code to look at, only words. Each place below handles that in
its own way. Read in the code, and the words of both programs tried with invented archives:

- **Extract of a tar** passes the error on as it is. Files shows "Could not extract x.tar.gz: Command failed: tar -xzf
  /..." (`startExtractJob`, `apps/backend/src/modules/archive/archive.service.ts:290`, and
  `apps/add-ons/file-manager/src/FileManager.tsx:371`). Opening a damaged tar does the same (`listTar`, `:444`).
- **Extract of a zip** calls every failure a damaged zip, a full disk too (`:581-584`).
- **A restore** looks for `ENOSPC` (`translateDiskFull`,
  `apps/backend/src/modules/backup/backup.service.ts:1026-1035`). `tar` says "No space left on device", so the answer
  is a bare 500.

## Decisions

All settled. None is open.

- **The words are taken from what `tar` wrote:** "No space left on device" and "quota exceeded", in any case of
  letters. Both programs print the system's own text for it.
- **Every sentence is one the app has for that case,** so nothing needs a drawing:
  - A full disk in Extract, tar or zip: "The disk is full. Free some space and try again." (`archive.service.ts:120`).
  - A full disk in a restore: "The disk filled up while restoring. Your home directory was left unchanged. Free some
    space and try again." (`backup.service.ts:1031`).
  - Any other failure of `tar` in Files: "The tar.gz file is damaged or not tar.gz", the sentence of `:1083` with the
    kind that was opened.
  - A `tar` that ran out of time: "Decompressing took too long (over 60 s)", the sentence of `:1081` with its own
    number.
- **The change of words happens in `extractTar`, `listTar` and `translateDiskFull`, not in `stageTarExtraction`.** The
  restore shares that one and has its own sentence.
- **The raw error goes to the server's log,** so nothing is lost for whoever looks for the cause.
- **Stored data stays as it is:** only words change. What is deleted after a failure is what is deleted today.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` (`extractTar`, `listTar`, the `catch` in `extractZip`) and a
  spec beside it
- `apps/backend/src/modules/backup/backup.service.ts` (`translateDiskFull`) and a spec
- `.claude/skills/verify-restore/model.json`, only through its script

## Files you must NOT touch

- `apps/add-ons/file-manager/`, `apps/core/`, the steps of the restore

## What to do

1. Failing tests with a stand-in `tar` first in `PATH` that lists as the real one and ends with the words of a full
   disk, then with other words. For the zip, a write that fails with `ENOSPC`.
2. The sentences.
3. A real full disk once, in a throwaway container with a small `tmpfs` as its home: Extract of a tar, Extract of a
   zip, and a restore. The free-space check may refuse the restore first. Fill the disk after the preview then.
4. `backup.service.ts` changed, so step 3 of the `verify-restore` skill: the sync. No step of the restore changes, so
   the model doesn't either.

## Acceptance

- In the three runs of step 3 a person reads the sentences above. The answers are in the outcome.
- After the failed restore, the listing of the invented home, with sizes and contents, is the same as before it.
- A file of random bytes named `x.tar.gz` gives the "damaged" sentence in Files, both when it is opened and when it is
  unpacked. No answer has the word "Command" or a path.
- The existing specs of both folders pass unchanged, but for one assertion that held busybox's own words.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-26)

Built as written, 1.803.0. Ready for deploy (`server`).

- **Where things are.** `archive.service.ts`: `isDiskFull` knows a full disk by the system's code or by the end of a line that
  a program wrote, `fullDisk` gives the sentence, and `tarFailed` turns a failed `tar` into one of the three sentences.
  `translateDiskFull` asks `isDiskFull` too, and its own list of words is gone. The errors as they were go to the server's log,
  2,000 characters of each at most, because GNU `tar` writes a line for every file.
- **One older assertion changed.** `archive.tar-names.spec.ts`, "refuses a name too long for any file", expected `bad archive`
  from Extract with busybox. Those are busybox's own words, which the Decisions above take away, so it expects the "damaged"
  sentence now. The Acceptance said that every spec passes unchanged; that line is corrected. The GNU half is as it was.
- **The brief was wrong in one point:** not both programs always print the system's text. For a file that the disk took a part
  of, GNU `tar` writes only `Wrote only 3584 of 10240 bytes`, and with one large file that is all it says. That line counts as a
  full disk too. The image's busybox writes `tar: write error: No space left on device` every time.
- **The words are read from what the program wrote, not from the error's message.** Node stops a program after 1 MB of error
  lines, and then the message has none of them. A file that is *named* "No space left on device" isn't taken for a full disk.
- **Also a folder that finds no space** gives the sentence, in a zip and in a tar. It was the raw error with a path.
- **Tests first:** 47 of the 50 new cases failed on the old code, in `archive.failed-unpacking.spec.ts` (with GNU `tar` and with
  busybox) and `backup.full-disk.spec.ts`. The three that passed are what 1.768.0 had brought to the restore. The write that a
  zip can't do goes to `/dev/full`, so the refusal is the system's own.
- **Each rule broken once, and seen by a test** (14): no words read, GNU's own line not taken, no quota, other capital letters,
  the words in the middle of a line, the message read in place of the error lines, no sentence for the time limit, one kind for
  every file, opening left out, nothing in the log for Files and for a restore, all of a long error in the log, a full disk
  called a damaged zip, and a folder without space.
- **On a real full disk,** a throwaway container with a `tmpfs` of 230 MB as the home, over HTTP, once with the image's busybox
  and once with GNU `tar` 1.35. The answers were the same for both:

  | What | Answer |
  | --- | --- |
  | Extract of a `.tar.gz` of 18 MB with 6 MB free | "The disk is full. Free some space and try again." |
  | Extract of a `.zip` of the same | "The disk is full. Free some space and try again." |
  | A restore, the disk filled when `tar` had begun | 413, "The disk filled up while restoring. Your home directory was left unchanged. Free some space and try again." |
  | 20,000 random bytes named `noise.tar.gz`, opened | 400, "The tar.gz file is damaged or not tar.gz" |
  | The same, unpacked | "The tar.gz file is damaged or not tar.gz" |

  The list of the home with modes, sizes and checksums was the same before and after the two unpackings, and before and after
  the failed restore. No working folder was left.
- **The model of the restore** gives its recorded results, and `model.json` has the new contents of `backup.service.ts`.
- **Left open** in [a todo](../../todos/raw-errors-an-unpacking-can-still-show.md): two errors that still have no sentence, and a
  list of contents that is too long to read.

The full `npm run check` runs once for this brief, 273 and 274; the outcome of 274 has its result.
