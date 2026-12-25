# Brief 248: An archive with a read-only folder unpacks in Files

**Depends on:** 243, which changes the same function.

**Builder:** Opus: folder modes, two programs that behave differently, and the ground for the restore.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A tar that holds a read-only folder with files in it can't be unpacked in Files. Go's module cache is made of such
folders. A restore of a backup fails for the same reason, and this brief lays the ground for that one.

The image's busybox `tar` gives a folder its mode when it makes it, and then can't write into it: "can't open
'./Mod/cache/f.txt': Permission denied", exit 1. GNU `tar` sets the mode of a folder at the end. Seen by the builder
of brief 194, and run again with a local busybox 1.30 on an invented folder of mode 0555. `--no-same-permissions`
doesn't help.

What helps: when the folder is there already, busybox writes into it and leaves its mode alone, exit 0.

`stageTarExtraction` runs `tar` (`apps/backend/src/modules/archive/archive.service.ts:673-736`), and `readTarListing`
reads the long listing but drops the mode (`apps/backend/src/modules/archive/tar-listing.ts:8-15`).

## Decisions

All settled. None is open.

- **The folders that the owner couldn't write into are made before `tar` runs, with mode 0700, and so are the folders
  above them.** A folder that is there keeps its mode, so each folder made this way has to get its listed mode later.
  All other folders are left to `tar`, because an archive can have 200,000 of them.
- **`TarEntry` gets the mode** from the first column of the long listing. When an archive names a folder twice, the
  last one counts.
- **After `tar`, those folders are set to 0700 once more,** because GNU `tar` has given them the listed mode by then
  and they still have to be moved.
- **The modes are given at the very end, deepest folder first, when the tree lies in its final place.** Linux refuses
  to move a read-only folder into another one.
- **A folder gets the mode that `tar` would have given it:** the listed one without what the umask takes off, and
  without the special bits. The umask is read from the staging folder, which Node makes with 0777. `process.umask()`
  without a value isn't used: Node's own documentation warns of it.
- **`stageTarExtraction` does this only when it is asked, and only Extract asks.** It hands the list of modes to its
  caller. A restore goes on exactly as today until 274.
- **A folder that was in the target before keeps its mode.** `mergeTree` merges into it, and only folders it moved in
  get one.
- **Deleting a staging folder makes its folders writable first when that is needed.** `fs.rm` with `force` stops at a
  read-only folder that holds a file, and the leftover would stay in the person's folder. Links are never followed for
  that.
- **Stored data stays as it is.** No file or folder that was in the target changes its content or its mode, apart from
  the files the archive replaces today.

## Files you OWN

- `apps/backend/src/modules/archive/tar-listing.ts`, `apps/backend/src/modules/archive/archive.service.ts`
  (`stageTarExtraction`, `extractTar`, `mergeTree`)
- `apps/backend/src/modules/archive/archive.tar-names.spec.ts` or a new spec beside it, and
  `apps/backend/src/modules/archive/testing.ts`

## Files you must NOT touch

- `apps/backend/src/modules/backup/`, `extractZip`: a zip's entries are written by Node, without modes

## What to do

1. Failing tests with both programs: a folder 0555 with a file, a folder 0555 inside another one, a private folder
   0700 above a read-only one, a folder 0000, one chosen file from a read-only folder, and the same archive unpacked
   over a folder that has some of it.
2. For each archive, note the modes that GNU `tar -xzf` gives in an empty folder. They are what the tests expect.
3. The change.

## Acceptance

- With each program, `stat` shows for every folder and file the mode that GNU `tar -xzf` gives, and the contents are
  the same.
- A private folder 0700 above a read-only one is never open to others, also not between two steps.
- In the running desktop: a folder `Mod/cache` at 0555 with a file in it is packed in the Terminal, unpacks in Files,
  and `ls -ld` shows `dr-xr-xr-x`. No `.archive-tmp-` folder is left.
- On a throwaway folder with invented files, everything the archive doesn't hold has the same content and mode before
  and after.
- The existing specs of the archive and backup folders pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-25)

Built as written, 1.755.0. A tar with read-only folders in it unpacks in Files, and the folders are read-only again when
everything is in its place. Ready for deploy (`server`).

- **Where things are.** `tar-listing.ts`: `TarEntry.mode`, and `closedFolders`, which picks the folders to make first and
  the ones above them. `archive.service.ts`: `makeClosedFolders` makes them with 0700 before `tar` runs, `mergeTree` gives
  the modes at the end, and `removeUnpacked` deletes a staging folder that has closed folders in it.
- **For brief 274:** ask with `openFolders: true`. The answer has `folderModes`, a map from the path in the tree to the
  mode, with the umask and the special bits already taken off. Without the question the map is empty and `tar` does what
  it did. Give them the deepest first, with `giveMode`, which follows no link.
- **"Couldn't write into" is taken as anything less than 0700 for the owner.** A folder without r can't be looked through
  for the size check, and one without x can't be entered, so 0666, 0333 and 0000 go the same way as 0555.
- **Two cases the brief didn't name.** An archive's own folder (`./`) can be read-only: GNU `tar` closes the staging folder
  with it, so that is opened again too, and the target keeps its own mode, as before. And where an archive names a folder
  twice, once closed and once open, it is made first as well, because busybox stops at the closed one.
- **What GNU `tar -xzf` gives** in an empty folder is checked by the spec itself, for the six archives that the tests
  expect it of. By hand on the image's busybox 1.37.0 one difference was seen, and it is as old as the image: a folder that
  isn't closed keeps its sticky bit there (1755, GNU 0755).
- **Tests first:** 26 of the first 42 cases failed on the old code, 15 of them with busybox. They ran as an ordinary user
  (id 1000), once with GNU tar 1.35 first in the path and once with the image's busybox first. Every case of the new spec
  passes in both. In the second run 15 older cases of the folder fail: six expect GNU's answers from the first `tar`, and
  nine pack with `xz`, which the image doesn't have.
- **Each rule broken once, and seen by a test** (17): not made first, made with an ordinary mode, not opened again after
  `tar`, nor the archive's own folder, a file in a folder's place opened too, the modes from the top down, a folder that was
  there given the archive's mode, the umask left out, no modes after a merge that stopped, a staging folder deleted without
  opening it, links followed while opening, a choice that makes every closed folder, one file's folders given the archive's
  modes, the restore asked too, the first of two entries counting, a special bit read as an x, and only folders without w
  counting. The one for links wasn't caught at first: the link has to lie in the closed folder. Not shown by a test: that
  `giveMode` leaves a link alone which someone puts in a folder's place in that moment.
- **By hand in the running desktop,** on a throwaway home and with the image's busybox: `Mod/cache` at 0555 and a private
  folder with a read-only one, packed with `tar -czf` in the Terminal, unpacked with Extract… in Files. `ls -ld` in the
  Terminal shows `dr-xr-xr-x` for `Mod/cache` and `private/ro`, and `drwx------` for `private`. Then the same archive into a
  folder with things of its own, a `private` among them: every row that was in the home had the same name, size, mode and
  checksum after. No staging folder was left.
- **One older test changed by a word:** the entry that `archive.tar-names.spec.ts` makes by hand has a mode now, because
  `TarEntry` has one.

**As it was:** a read-only folder in the target that the archive has a file for still stops the unpacking, with the raw
"EACCES" as its message. GNU `tar` refuses that too. Nothing in that folder changes.

**Brief 243's rest is gone:** a choice with a bracket or a star works with a read-only folder in the archive, and leaves no
folder behind with either program.
