# Brief 244: Staging one hunk of an old text file keeps its letters

**Depends on:** 245, whose decoder it uses.

**Builder:** Opus: today this can write damaged text into a commit.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Staging one hunk of an old Romanian text file in Git GUI can damage it in the next commit. The new lines go into the
index with replacement signs, and git says nothing.

`diff` hands the output of `git diff` to the browser as UTF-8 text
(`apps/backend/src/modules/git/git.service.ts:262-276`), so every letter that isn't UTF-8 is a replacement sign by
then. Git GUI cuts one hunk out of it and sends it back, and `applyPatch` feeds it to `git apply --cached` as UTF-8
(`:511-525`). Shown by a small script on an invented repository with a windows-1250 file:

- When the lines around the change are plain ASCII, git takes the patch, and the index has the bytes `EF BF BD` where
  the letters were.
- When a line around it has such a letter, git refuses, and the person reads git's raw error.

The file in the folder isn't touched, and staging the whole file is right. Only the index, and then the commit, get
the damaged text.

## Decisions

All settled. None is open.

- **`diff` decodes each file's part of the output by itself:** UTF-8, else windows-1250 when it has no NUL byte. A
  part starts at a line with `diff --git `, which no line of a file's content can start with. windows-1250 gives 256
  different characters for 256 bytes, so the text can be turned back exactly, whatever the encoding really is.
- **`applyPatch` finds out which one it was by asking again:** it takes the file's name from the patch with `git apply --numstat -z`,
  runs the `git diff` that the person was looking at (`--staged` for a reverse), and looks at the bytes. If they
  aren't UTF-8, the patch is written in windows-1250. The browser isn't asked, so Git GUI doesn't change and an old
  copy of it works.
- **A patch with a letter that windows-1250 doesn't have can't come from that diff,** so it is refused with today's
  sentence: "That hunk no longer applies because the file changed underneath it. Refresh and try again." (`:521`).
  Nothing is staged.
- **The diff ends as it does today,** without the last line break, because Git GUI builds its patch from it.
- **A file that changed from UTF-8 to windows-1250 or back** has both kinds of bytes in one part. It is read as
  windows-1250 whole. Some letters look odd there, and staging is still exact.
- **Stored data stays as it is.** Commits and index entries that already have replacement signs aren't changed. A
  UTF-8 file goes the same way as today, byte for byte.

## Files you OWN

- `apps/backend/src/modules/git/git.service.ts` (`diff`, `applyPatch`), the decoder's file from the brief before, and
  its other direction
- `apps/backend/src/modules/git/git.brief76.real.spec.ts` or a new spec beside it that runs real git

## Files you must NOT touch

- `packages/ui/`, `assertPatch`, the arguments of `git apply`, the working tree

## What to do

1. Failing specs with real git and an invented repository: one of two hunks of a windows-1250 file, with ASCII around
   it and with Romanian letters around it; staged and unstaged; a repository with one such file and one UTF-8 file in
   one diff; a deleted and a new file in windows-1250; a file whose own name has Romanian letters.
2. After each, compare the bytes of `git show :<file>` with what `git add -p` gives for the same hunk.
3. The two changes.

## Acceptance

- In every case of step 1 the index has the same blob id as after `git add -p` for that hunk.
- For UTF-8 files the patch that reaches git is byte for byte the one of today, and the specs of the git folder pass
  unchanged.
- The files in the working folder are byte for byte as before each call.
- In the running desktop with Git GUI from the catalog, the diff of such a file shows its Romanian letters, one hunk
  is staged, and `git diff --cached` in the Terminal shows no replacement sign.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-25)

Built as written, 1.773.0. Git GUI shows the letters of an old Romanian file in its diff, and staging or unstaging one hunk
of it gives the same blob as git's own `add -p` or `reset -p`. Ready for deploy (`server`).

- **Where things are.** `text-encoding.ts` has both directions and `splitDiff`. In `git.service.ts`, `diff` decodes each
  file's part by itself. `patchBytes` and `fileBytes` turn the patch back into bytes. A patch of plain ASCII goes to git at
  once, one with letters costs two more git calls, and four for an old file.
- **One check more than the brief has.** The patch's lines with letters must be in the diff that is asked for again, byte
  for byte. Without it, a hunk of an old file that was changed or put back since would go into the index as UTF-8, among
  the old letters. Now it is refused with the same sentence. A UTF-8 file that changed since goes to git as before, and git
  decides.
- **A part also starts at `diff --cc` and at `* Unmerged path`,** which git writes in a merge with conflicts. Else a UTF-8
  file before such a part would be read as windows-1250 with it.
- **A file's name is looked for in both encodings.** With `core.quotePath` off, git writes the name's own bytes into the
  diff, beside the old letters. A name that is windows-1250 itself can't be an argument, so then the whole diff is asked
  for.
- **The `\r` before the last line break stays** where the last file of a diff is windows-1250. It belongs to the file, and
  without it a hunk at the end of a Windows file isn't exact.
- **Tests first,** with the real `execa` and real git beside it: 25 of the first 30 cases failed on the old code. Git
  refused the patch, or the index had `EF BF BD`. Four of the other five hold what a UTF-8 file has today: a small program
  in git's place keeps what `git apply` reads, and the bytes are the patch as it was sent.
- **Each rule broken once, and seen by a test:** the diff not split, the `\r` taken off or kept everywhere, the patch
  sent as it came, the encoding of the part not asked, its lines not looked for, the index or the new diff not looked at,
  the unstaged diff asked for a reverse, a name that isn't UTF-8 read as text, a changed UTF-8 file refused. The
  encoding of the part wasn't caught at first, so a case was added: the same word new in both encodings.
- **By hand in the running desktop,** with Git GUI from the catalog, on a throwaway home: a file with two changed lines
  showed replacement signs, and "Stage hunk" ended with "patch does not apply". Now both hunks show their letters, one is
  staged, and the blob is the one that `git add -p` gives. Both files in the folder kept their checksums. In the Terminal
  `git diff --cached` has no byte of a replacement sign. The Terminal itself is UTF-8, so the letters were read there
  through `iconv`.

**Not repaired, and older than this brief:** the last hunk of any other file with Windows line breaks. That is every
UTF-8 file, and an old file whose changed part is plain ASCII. Git refuses it, or stages its last line without the `\r`.
The brief wants a UTF-8 file's patch as it is today, so this is [a todo](../../todos/the-last-hunk-of-a-file-with-windows-line-breaks.md).

The size limit of the diff now counts bytes, as for Compare with HEAD.

The full `npm run check` ran once, after the last of briefs 245, 244, 250 and 251.
