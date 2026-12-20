# Brief 176: Update and Upgrade count from the installed versions

**Depends on:** nothing.

**Builder:** Sonnet: one diff source for three offers, three job titles, and one generation that stops being kept.

**Before you start:** run `brief-board guide`.

Filed 2026-12-20 from the todo [updates-rows-read-from-the-installed-versions](../../todos/updates-rows-read-from-the-installed-versions.md),
seen while building [brief 173](../done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md).

## Context

Settings → Updates offers up to three moves for the Linux apps: Rebuild (the apps a newer image's pin left on an
older commit), Update (fixes on this release) and Upgrade (the next release). Each lists the installed apps with a
"from → to" version. In `apps/backend/src/modules/linux-apps/linux-app-updates.service.ts`:

- **Rebuild** (`rebuildOffer`) takes "from" off each app's installed version: it calls
  `diffVersions(behind, new Map(), …)`, so the installed store path's version is the "from".
- **Update and Upgrade** (`offer(from, to, installed)`) take "from" off the current pin's package list:
  `rowsByAttr(await this.apps.rowsFor(from.commit), attrs)`. An app built on an older pin is listed from the version
  the current pin has, not the one installed, so beside a Rebuild it shows a smaller change than it will get.

Two smaller things from the same todo:

- **The job titles show the raw snapshot.** `apps/core/src/modules/settings/UpdatesSettings.tsx` (the done-job
  title, around line 66) reads `Back on ${job.target}`, `Rebuilt on ${job.target}` and `Now on ${job.target}`, so a
  finished job says "Rebuilt on nixos-26.11.2320.…" where the rest of the pane says "NixOS 26.11, build 2320
  (c56a87d8)" (`releaseName` and `buildName` in `apps/core/src/modules/settings/updates.ts`).
- **The Rebuild keeps a generation nothing can use.** `rebuild()` ends with
  `deleteOlder(steps, "Deleting the old builds", state.previous)`, keeping the previous pin's profile generations.
  But `restorable()` refuses Go back when that pin is older than the image's, so in that case the kept generation
  only holds disk until Free space.

## Decisions

All settled. None is open.

- **One source for "from": the installed version**, in all three offers. Update and Upgrade pass no "from" rows, as
  Rebuild does, so `diffVersions` uses each installed app's version. The `from` pin stays in the cache key and in the
  "Comparing … with …" log line. If `rowsFor(from.commit)` then has no other caller, it goes from this service.
- **The three done titles use the pane's words:** "Back on NixOS 26.11, build 2320 (c56a87d8)", and the same for
  Rebuilt on and Now on. `job.target` is the raw snapshot, so a helper beside `releaseName` and `buildName` turns a
  snapshot into that text. A snapshot it can't parse is shown as it is.
- **The Rebuild keeps the previous pin's generations only while Go back can use them.** When `restorable()` says
  no, the clean-up gets `null` and deletes them with the rest. The pin state's `previous` is left as it is: `status()`
  already hides Go back.
- **Apps installed outside nixpkgs** stay out of all three offers, as they are today (`installedFromNixpkgs`).

## What to do

1. The backend change and its tests in the service's spec file: an app installed from an older commit than the
   current pin shows its installed version as "from" in Update and Upgrade; an app on the current pin shows the same
   rows as before.
2. The Rebuild's clean-up: a test where the previous pin is older than the image's and its generation is deleted,
   and one where Go back is still possible and it is kept.
3. The titles, with a test of the helper (a normal snapshot, and one it can't parse) and of the three done titles.
4. One test at a time while you work (`npx jest <file>` in `apps/backend`, `npx vitest run <file>` in `apps/core`),
   then `npm run check` once at the end.

## Files you OWN

- `apps/backend/src/modules/linux-apps/linux-app-updates.service.ts` and its spec
- `apps/core/src/modules/settings/UpdatesSettings.tsx`, `apps/core/src/modules/settings/updates.ts` and their tests
- `corpus/wiki/decisions-linux-apps-built.md` (the Updates section says where "from" comes from and when the Rebuild
  keeps the previous generation), `corpus/wiki/status.md`, `corpus/log.md`

## Files you must NOT touch

- The pins file format, the generations helpers (`generations.ts`) and the Go back rule in `restorable()`
- The Linux apps pane outside Updates

## Acceptance

- The new tests pass, and the existing Updates tests pass unchanged except where a "from" version was asserted from
  the pin's list.
- `npm run check` exits 0.
- In the dev container, Settings → Updates after a Check: the Update or Upgrade rows show the installed versions, and
  a finished job's title reads in the pane's words (a screenshot, Apricot light, kept out of git). If no Update or
  Upgrade is on offer that day, say so in the outcome and rely on the tests.
- `bash corpus/lint.sh` is clean.
- The outcome names the owner step: `node cli.ts imbatranim-os server` from vps-deploy (the backend and the web build
  ship in the image).
