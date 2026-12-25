# Brief 247: A refused archive leaves no empty folder behind

**Depends on:** none.

**Builder:** Sonnet: one condition around the unpacking, with its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Extract in Files makes the new folder first and looks at the archive's names after that. When the archive is refused
or damaged, the empty folder stays, and the next try makes a second one beside it.

`extract` calls `mkdir` at `apps/backend/src/modules/archive/archive.service.ts:477`, before `extractZip` and
`extractTar` check anything. `freeDest` (`:858`) then takes `name (2)` for the next try, because `name` is there. Seen
by the builder of brief 235. Two tests write the leftover down as today's behaviour
(`apps/backend/src/modules/archive/archive.tar-names.spec.ts:124` and `:130`).

A lone compressed file does this right already: `extractLone` remembers the first folder that `mkdir` made and removes
what it made with `removeMade` (`:59-68`, `:902`, `:944`).

## Decisions

All settled. None is open.

- **`extract` does the same as `extractLone`:** it keeps what `mkdir` answers and calls `removeMade` when the
  unpacking failed.
- **Only folders that this call made can go, and only empty ones.** `mkdir` names the first folder it made, and
  `rmdir` refuses a folder that holds something. A folder that was there before stays, empty or not.
- **An unpacking that failed after some files were in keeps the folder with them,** as today.
- **Stored data stays as it is.** Empty folders that earlier tries left aren't looked for.

## Files you OWN

- `apps/backend/src/modules/archive/archive.service.ts` (`extract`)
- `apps/backend/src/modules/archive/archive.tar-names.spec.ts` (the two lines change on purpose) and
  `apps/backend/src/modules/archive/archive.service.spec.ts`

## Files you must NOT touch

- The checks of the names, `extractLone`, `apps/add-ons/file-manager/`

## What to do

1. Change the two expectations first and see them fail. Add a zip with a name that climbs out, a damaged tar, a target
   two folders deep that isn't there, and a target that was there and is empty.
2. The change.

## Acceptance

- A refused or damaged archive leaves the folder tree as it was, the new target's parents included.
- A target that was there before is there after, also when it is empty.
- On a throwaway home with invented files, the listing of every file and folder is the same before and after a refused
  archive.
- In the running desktop, a file of random bytes named `broken.tar.gz` is unpacked twice in Files: no folder `broken`
  and no `broken (2)`.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-25)

Built as written, 1.754.0. When an archive is refused or damaged, the folder that Extract had made for it goes again,
with the new folders above it. Ready for deploy (`server`).

- **The change** is in `extract` in `archive.service.ts`. It keeps what `mkdir` says it made and calls `removeMade` when
  the unpacking failed, as `extractLone` does. `rmdir` is what keeps a folder that holds something.
- **Tests first:** 50 of the archive folder's 275 failed on the old code. Most are older ones for refused names, which had
  the leftover written down: in `archive.tar-names.spec.ts`, as the brief says, and also in `archive.service.spec.ts` for
  zips and in the names' tests that brief 246 added to `archive.brief78.spec.ts`. The new ones take, with both `tar`
  programs, a name that climbs out, an archive that is cut off, random bytes, and one that `tar` can't unpack whole. Each
  goes to a target three folders deep, to no target twice, to an empty folder that was there and to a full one.
- **Each rule broken once, and seen by a test:** `rm` in the place of `rmdir` (a file that someone puts into the new folder
  while `tar` runs would go), only the last folder removed, a folder that was there removed too, the removal going on
  above the first new folder, and not waiting for the unpacking. The specs ran as an ordinary user (id 1000), with GNU tar
  1.35 first in the path and the image's busybox 1.37.0 beside it.
- **By hand in the running desktop,** on a throwaway home and with the image's busybox: 4,000 random bytes named
  `broken.tar.gz`, unpacked twice with Extract… in Files. Both tries say that it could not be extracted. No `broken` and
  no `broken (2)`, no staging folder, and every name, size, mode and checksum in the home as before.
- On the same walk a zip with the stored bytes `caf\xe9.txt` and an unflagged `ţ.txt` showed both names in Files, and
  `café.txt` came out alone ([brief 246](246-a-zip-name-is-the-same-in-the-list-and-on-the-disk.md)).
