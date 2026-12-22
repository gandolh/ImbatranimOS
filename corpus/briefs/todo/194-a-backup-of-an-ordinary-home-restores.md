# Brief 194: A backup of an ordinary home restores

**Depends on:** brief 181 (restoring keeps what came after the backup), which changes the same function. Build that
one first.

**Builder:** Opus: the extraction checks are a security boundary, and a wrong rule either loses a home or lets an
archive out.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by the second, deeper improvements sweep over the estate's repos. The code was read again before
filing. Line numbers are from that day.

## Context

A backup of a normal home can't be restored today. The download works, the preview says it fits, and after typing
RESTORE the restore refuses its own archive.

Run on 2026-12-22, each time a fresh backup restored onto the same home. A plain home restores. Each of these alone
makes the restore fail after a preview without a warning:

- 10,001 small files (one `node_modules` folder often holds more): 413, "Archive has too many entries (max 10000)".
- A link whose target is missing. Firefox keeps one called `lock` in its profile: 400.
- A link to a system file, as in a Python virtual environment: 400.
- An absolute link to a file in the same home: 400.
- One file with two names, which a local `git clone` makes: 400.

The preview (`listTarball`, `apps/backend/src/modules/backup/backup.service.ts:575-604`) allows 200,000 entries.
`apply` then calls `stageTarExtraction` in `apps/backend/src/modules/archive/archive.service.ts:649-709`, which has
the limits of Extract in File Manager: 10,000 entries (`:44`), 60 seconds (`:37`) and no links out
(`verifyExtractedTree`, `:716-758`). `apply` also drops the upload first (`backup.service.ts:391`), so the next try
says "That upload has expired".

## Decisions

All settled. None is open.

- **A restore puts links back as links.** They are never followed, neither while checking nor while counting bytes.
  The home may hold such links already, so an archive gains nothing by bringing one.
- **A file with several names is accepted when all its names are inside the staged tree**: the count found there
  equals its `nlink`. Otherwise it is refused, as today.
- **A restore has its own limits:** 200,000 entries, the preview's number, and 10 minutes for `tar`. They are passed
  to `stageTarExtraction` as options. Extract in File Manager keeps its limits and its rules.
- **What the restore itself reads must be real.** `.imbatranim`, the staging folder in it, the manifest and the
  database snapshot are checked with `lstat`. A link in their place is refused.
- **Names that climb out (`..`) and absolute names stay refused.**
- **What the listing already shows is refused in the preview**, before anybody types RESTORE.
- The spec that refuses a link to `/etc` (`backup.brief80.spec.ts:372`) changes on purpose: the link comes back as a
  link, and nothing is read or written through it.

## Files you OWN

- `apps/backend/src/modules/backup/backup.service.ts` and its specs
- `stageTarExtraction` and `verifyExtractedTree` in `apps/backend/src/modules/archive/archive.service.ts`, and the
  archive specs
- `docs/backup.md`

## Files you must NOT touch

- Extract's behaviour, the archive's format, the exclusion list, `apps/backend/src/modules/files/`

## What to do

1. Write a spec that takes a real backup of a temporary home and restores it, once for each of the five cases.
2. Write specs for the hostile ones: a file entry that goes through a link the same archive brings, a snapshot that is
   a link, a second name for a file outside the tree.
3. Add the options and pass them from `apply`.
4. Try both on the image's busybox `tar` as well as GNU `tar`. They create links at different moments.

## Acceptance

- The five homes restore with their links and their two-named files as they were.
- The three hostile archives are refused or stay inside the staging folder, with both programs.
- The archive specs for Extract pass unchanged.
- `npm run check` exits 0. Deploy step: `all`, the owner's.
