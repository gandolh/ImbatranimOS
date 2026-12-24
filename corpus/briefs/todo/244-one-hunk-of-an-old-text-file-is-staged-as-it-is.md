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
