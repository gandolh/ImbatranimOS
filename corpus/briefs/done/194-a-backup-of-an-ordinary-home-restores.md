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

## Outcome (2026-12-22)

Done in the commits that name brief 194: the change is 1.682.0, these closing words are 1.686.0. Ready for deploy.

- **The five homes restore,** each from its own backup onto the same home, with their links and two-named files as they
  were. A link with two names keeps both as well.
- **`stageTarExtraction` takes `maxEntries`, `timeoutMs` and `keepLinks`.** A restore passes 200,000, ten minutes and
  true. Extract passes none of them, and its specs pass unchanged.
- **With `keepLinks` a name is checked as text,** not against what lies in the home today. Without that, a link to a
  system file in the home refused the same link in the backup. It also closes what brief 181 left here: a folder of the
  backup that is a file in the home today no longer stops the restore with `ENOTDIR`, and the file goes to the Trash.
- **`archive/tar-listing.ts` reads what an archive holds** for the preview, the restore and Extract in File Manager. It
  asks `tar` for two listings: the short one gives the names, and says where in a line of the long one the name is. So a
  size, a kind and a link's target are read from the right place, whatever is in a name. Two names for one file are shown
  as two names with both programs.
- **`refuseUnsafeEntries` is the rule for names, before `tar` unpacks anything.** Names are compared by the path they
  mean, so `a//b` and `./a/b` are one. A link never shares its path with something else, and nothing lies below a link. A
  second name for a link counts as a link. A file that comes twice is fine, and so is a folder packed twice, with the
  links in it. The folders `tar` makes by itself count toward the limit.
- **A restore takes one database, under the one name every version of the backup has written.** The snapshot, the
  manifest and the folders above them are plain files and folders. A manifest has 1 MiB at most.
- **A restore takes what a backup holds, and nothing where a backup leaves something out:** the Trash, the Browser's key,
  the builds of installed apps, and `-wal`, `-shm` and `-journal` of the snapshot and of the live database. No version in
  the history has ever packed one of these. Everything else in `.imbatranim` and in the database's folder is a plain file
  or folder with one name. The preview checks it in the listing, and the restore on the disk.
- **An installed app comes back as its row.** A row stays when it names a build the way an install writes it
  (`marketplace/installed-build.ts`), and the Store makes its paths from such rows only. An app without its build is shown
  as "Its build is missing (restored from a backup?)", with a Reinstall button.
- **The Trash is three folders, not links** (`trashDirs`), for the list, for filling, for emptying and for a restore's
  displaced folders. When a restore can't use it, the old files stay in the rollback folder, and the answer names it. The
  info of an entry and the Browser's key are read from plain files.
- **An uninstall removes an app's folders only when the folders above them are folders.** With `~/.config` as a link, the
  app can be uninstalled without its data, and the message says why the data stays.
- **One backup or restore at a time.** A second one gets a 409.
- **The room a restore asks for** is the bytes and 4 KB for every file and folder (`neededBytes`).
- **The container starts when `notes` or `configs` is a link to something that is gone.** `entrypoint.sh` says which
  folder it could not make.
- **The preview says what a backup brings with it,** and to restore only one's own or a trusted person's.

**Extract changed in one way:** `stageTarExtraction` applies the rule for names to it too. Nineteen archives made by GNU
tar, bsdtar and busybox (whole folders, names with spaces, arrows and line breaks, long paths, absolute names, a folder
packed twice) unpack as before, read by GNU tar and by busybox. Its specs pass unchanged.

**Two specs in `backup.brief80.spec.ts` changed.** The one for a link to `/etc` is the one the brief names: the link comes
back, and nothing is read or written through it. The other is "refuses a ../ traversal entry, and nothing escapes". It
expected the preview to take such an archive and the restore to refuse it, against the decision that what the listing
shows is refused in the preview. Now it expects the preview's refusal, and still that nothing escaped. That the restore
refuses such a name without the preview has a spec of its own.

**Tests:** `backup.links.spec.ts` (81) and `archive.tar-names.spec.ts` (19) run with the first `tar` in the path,
GNU's in the gate, and with busybox's. `installed-build.spec.ts` (12) is new, and the specs of the Trash, the app folders,
the Browser's key and the Backup page grew. Each rule was broken once to see a spec fail. The ten minutes and
`entrypoint.sh` have no test; the script was run in a throwaway folder with two such links.

**On a throwaway home in the dev container,** a real backend over HTTP with the image's own `tar`: 25,000 files, the three
kinds of link, `notes` as a link and a local `git clone` came back in one restore, and `git fsck` had nothing to say.

**Left:** a home with a read-only folder that holds a file still can't be restored on the image
([todo](../../todos/a-read-only-folder-makes-a-restore-fail.md)), and
[four loose ends of a restore](../../todos/four-loose-ends-of-a-restore.md).

**Checks run (2026-12-23),** in the dev container on a busy laptop. In `npm run check` the typecheck, the lint, the format
check and the conventions passed. Its last step, the tests, failed in each of four runs, only on tests that
[brief 187](../todo/187-tests-that-hold-on-a-busy-machine.md) lists for a busy machine. Each of them passed alone:

- `wayland.gateway.spec.ts`, "keeps a session through a reload…", in three runs (42 ms alone).
- `local-identity.e2e-spec.ts`, "slows down a guesser…", in one run (the file takes 4.6 s alone).
- `WindowsButton.test.tsx`, "shows 0 with no windows…", in one run (0.7 s alone).

Then all tests ran once more, none replayed and none stopped by another's failure: the backend's 1,351 and its 226 e2e
tests passed, and so did the 1,287 of the kit and the add-ons and 1,010 of the desktop's 1,011. The one left was
`WindowsButton` again, and all 1,011 had passed in the third run. `bash corpus/lint.sh` passed too.

**Check still to run:** the image build and its health check. **Owner step:** from the vps-deploy checkout,
`node cli.ts imbatranim-os all`.
