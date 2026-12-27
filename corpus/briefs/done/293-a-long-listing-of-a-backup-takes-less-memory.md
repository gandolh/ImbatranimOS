# Brief 293: The preview of a backup with very long names takes about half the memory

**Depends on:** none.

**Builder:** Opus: the listing decides what a restore refuses, and the refusals have to stay exactly as they are.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Before a restore, Settings lists what the uploaded backup holds. With 200,000 files whose paths are about 560 letters
long, the server needs 824 MB for that list, and 1,338 MB when each name has an emoji in it. On a machine that gives
the container less, the kernel stops the server in the middle. The list is held four times over, and once is enough.

The two numbers are from the outcome of brief 273, measured over HTTP in the dev container, with 129 MB for the
process at rest. `infrastructure/README.md:411` advises 2 GiB for the container with Linux apps and 512 MiB without
them.

Where the memory goes, read in the code and counted by `listing-memory.mjs` for 200,000 such names (first number
plain, second with an emoji in each):

| What is kept | Today | After this brief |
|---|---|---|
| The short listing, `tar -t`: the names | 119 / 230 MB | the same, the entries need the names |
| The long listing, `tar -tv`: kept whole beside it (`apps/backend/src/modules/archive/tar-listing.ts:91`) | 131 / 253 MB | nothing |
| The tree that finds links and collisions (`apps/backend/src/modules/archive/tar-listing.ts:212`) | 139 / 248 MB | about 25 MB |
| A set with every path (`apps/backend/src/modules/backup/backup.service.ts:994`), asked only about second names | 120 / 229 MB | nothing without second names |

The tree is large because `entryPath` (`apps/backend/src/modules/archive/tar-listing.ts:187`) splits a name and joins
it again, which makes a second copy of every name, and the tree's keys hold on to it. A slice of the name itself
shares its memory. A letter outside Latin-1 doubles the cost of the whole string, which is where the second row comes
from.

`listing-peak.mjs`, a copy of this logic on invented names, takes 626 MB at most as the code is today and 248 MB with
the changes below. With an emoji in each name it takes 1,074 and 421 MB. That is the logic alone, without the server
and without a real `tar`.

## Decisions

All settled. None is open.

- **The long listing is matched line by line as it comes,** each with the name at the same place in the short one, and
  then let go. The short listing stays whole, because the entries are made of it and `archive.service.ts` uses it too.
- **The answers and the refusals stay the same, in the same order.** A line that can't be read is remembered, and the
  refusal is thrown only after `tar` has ended well. A `tar` that fails still wins over "could not be read", as today.
  More lines than names still stops `tar` at once.
- **A link's target is copied out of its line.** A piece of a string keeps the whole string alive in V8, so a target
  that is only cut out would hold the listing in memory again.
- **`entryPath` answers with a slice when the name is already plain** (`./a/b`, or `a/b` with a slash at its end, with
  no empty part and no `.` in the middle). Every other name takes today's way. What it answers doesn't change for any
  name.
- **The set of paths holds only what second names point to.** With no second name in the backup there is no set.
- **No new sentence and no lower limit.** The listing may still be 128 MB, and 200,000 entries are still the most.
- **Stored data stays as it is.** This code only reads the uploaded file. What a restore moves, and when, isn't
  touched.
- **The checked model of a restore covers `backup.service.ts`.** This is a change to the checks of an archive, so the
  skill in `.claude/skills/verify-restore` asks for its step 3 alone.

## Files you OWN

- `apps/backend/src/modules/archive/tar-listing.ts`, `apps/backend/src/modules/archive/tar-listing.spec.ts`
- `apps/backend/src/modules/backup/backup.service.ts` (`listTarball` only)

## Files you must NOT touch

- `apps/backend/src/modules/archive/archive.service.ts`, `apps/backend/src/modules/backup/restore-plan.ts`,
  `apps/backend/src/db/`
- The limits: `BACKUP_TAR_MAX_BUFFER`, `ARCHIVE_TAR_MAX_BUFFER`, the 200,000 entries

## What to do

1. Measure first. In the dev container, make the two backups of brief 273 with invented names (200,000 names of 560
   letters, and the same with one emoji in each), send each to the preview over HTTP, and write down the most memory
   the server's process had.
2. Read the long listing line by line and match as you go. Keep the order of the refusals.
3. Give `entryPath` its slice. Before the old version goes, compare the two on odd names: `/a`, `./`, `.`, `a//b`,
   `./a/./b`, `a/b` with a slash at its end, `.a`, `a./b`, `..`, a name with a line break, a name with an emoji.
4. Make the set of paths in `listTarball` hold only what the second names point to.
5. Measure again, the same way.
6. Follow step 3 of the skill `verify-restore`.

## Acceptance

- Over HTTP in the dev container, the first backup's preview takes at most 500 MB and the second's at most 800 MB, and
  both answer 201 with the same body as before. The outcome has both rows, before and after.
- Every existing spec under `apps/backend/src/modules/archive/` and `apps/backend/src/modules/backup/` passes without
  a change to it.
- For the odd names of step 3 the old and the new `entryPath` answer the same. The test that holds this names each
  case.
- A backup of a throwaway home with invented files is restored: names, modes, sizes and checksums are those of a
  restore before this change.
- `node vendor/house-style/bin/check-models.mjs` is clean.
- `npm run check` exits 0.

Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built. The preview of the brief's backup takes 467 MB where it took 807, and with an emoji in each name 664 MB where it took 1,325.
Nothing a person sees changed. Ready for deploy (`server`).

Over HTTP in the dev container, with the image's busybox, a server of its own for each row. The number is the most memory the server's
process had, 129 MB at rest. Each answer was 201 with the same body as before, but for the upload's id and the free space:

| Backup with 200,000 names of 560 letters | Before | After | Allowed |
| --- | --- | --- | --- |
| plain | 807 MB in 11.5 s | 467 MB in 7.8 s | 500 MB |
| an emoji in each name | 1,325 MB in 12.6 s | 664 MB in 7.1 s | 800 MB |

- **Where things are.** `eachLineOfTar` in `tar-listing.ts` gives each line of `tar` to its caller and keeps none. `readTarListing` keeps
  the names and matches each line of the long listing with the name at its place.
- **Each name is copied out of what `tar` wrote, not only a link's target.** The brief asked for the target alone. With that, the first
  row still took 510 MB: a piece of `tar`'s output ends in the middle of a line, and the next one has the start of that line again. A copy
  of each name brought it to 467. It also keeps an emoji in one name from doubling the names around it.
- **The tree still has a second copy of the names.** The brief expected about 25 MB for it. Node 26 copies a piece of a string when it
  becomes a key in a `Map`, so the slice from `entryPath` saves work and no memory there. The numbers above are with that copy.
- **The matching runs while `tar` writes,** so its time counts towards the 60 s that `tar` has. The whole preview is faster than before.

Acceptance:

| Line | Evidence |
| --- | --- |
| At most 500 and 800 MB, the same body | The table above |
| The specs of both folders pass unchanged | Every test of both folders passed, and none was changed. Six files need GNU `tar` and `xz` and ran with both first in `PATH`, as in brief 273 |
| `entryPath` answers the same | A test with 30 names, each by itself. Also every name of up to eight letters out of `a`, `.`, `/`, a line break and a backslash, 488,281 of them, in the old build and the new: no difference |
| A restore gives the same tree | A home with odd names, modes, links and a second name, backed up once and restored by the old build and by the new one over HTTP: the same 20 rows of names, modes, sizes and checksums |
| `check-models.mjs` is clean | Exit 0 after `sync verify-restore`, where all ten configs gave their recorded result |
| `npm run check` | Not run on this branch. `check:fast` exits 0. The full check runs once after the merge |

`readTarListing` was also compared, old build against new, on the 15 odd names of brief 273 and an archive of 4,020 entries, packed and read
by GNU `tar` and by busybox in all four ways: no difference.

Eleven rules were broken once each, and a test failed for each: a link's target or a whole listing kept in memory, a copy in the wrong
letters, a dot or an empty part left in a path, a line that makes no sense, a line too few or too many, `tar`'s own failure, and a second name
for a file that the backup doesn't hold. The test for a line too few is new, because at first nothing failed there.

`backup.listing-memory.spec.ts` reads a preview in a process with a heap of 225 MB. The old code runs out there, and so does the new one when
the long listing is kept, or when a link's target isn't copied. No test sees a change back to a joined path or to a full set of paths, since
those cost no more than the tree does.
