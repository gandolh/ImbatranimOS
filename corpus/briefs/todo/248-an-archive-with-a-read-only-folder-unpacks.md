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
