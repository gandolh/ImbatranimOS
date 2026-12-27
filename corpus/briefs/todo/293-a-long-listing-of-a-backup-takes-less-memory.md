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
