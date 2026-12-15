# Brief 173: Updates rebuilds the apps a newer image pin left behind

**Depends on:** Brief 172, so the versions this offer lists are read for every app.

**Builder:** Opus: a new offer across the backend and the pane, proved in a desktop tab on the kept Nix volume.

**Before you start:** run `brief-board guide`.

Filed 2026-12-15 from the todo
[updates-rebuilds-apps-an-image-pin-left-behind](../../todos/updates-rebuilds-apps-an-image-pin-left-behind.md).

## Context

Brief 170 moved the image's nixpkgs pin from NixOS 26.05 to 26.11 and found a gap. When a new image's pin is newer
than the one the installed apps were built from, the image's pin wins at the next start, but boot never downloads,
so the installed apps stay on the old commit. Settings → Updates then offers nothing:

- an offer exists only for a snapshot newer than the current pin (`linux-app-updates.service.ts`, `status()` and its
  `newer()`), and
- the offer compares the two pins' package lists (`offer()`: `rowsFor(from.commit)` against `rowsFor(to.commit)`),
  not what is installed.

On the 2026-12-14 walk, an image pin of 26.11.2099 over 26.05-built apps read "3 rebuilt, no changes" while Firefox
went from 159 to 162. After a deploy that moves the pin, a desktop can keep an unsupported Firefox with nothing in
the UI saying so. Under the container's 1 GiB cap, Nix peaked at 754 MiB during that rebuild.

Each element of `nix profile list --json` should carry a locked `url` (`github:NixOS/nixpkgs/<commit>`) beside
`originalUrl` (`flake:nixpkgs`); `parseProfileList` reads only the second today. That locked commit says which pin
an installed app was built from. Not yet seen in this repo's container (it was stopped when this brief was filed):
step 1 checks it first.

## Decisions

All settled. None is open.

- **A third offer, Rebuild.** When any installed nixpkgs app was built from a commit other than the current pin's,
  `GET /linux-apps/updates` returns a `rebuild` offer: the current pin, and one row per installed app whose version
  changes, from the version installed now (Brief 172's parser) to the version in the current pin's package list.
- **Running it moves nothing.** It runs the same rebuild Update and Upgrade run (`nix profile upgrade` of every
  installed app and Xwayland), onto the pin the desktop already has. The registry and `pins.json` don't change, so
  Go back is unaffected.
- **The pane shows it first**, as the same offer row Update and Upgrade use: title "Rebuild on <release>, <build>",
  action "Rebuild", and the version rows. The pane's summary line reads "Updates are available" while it is offered.
- **The confirm dialog asks for the Linux apps to be closed first**, because a rebuild with apps open can pass the
  1 GiB cap. Its text follows the Update dialog's ("Every installed Linux app is rebuilt on …"), plus one sentence:
  "Close your Linux apps before you start: the rebuild needs the memory they use." The Update and Upgrade dialogs
  get the same sentence; the rebuild they run is the same.
- **Never at boot.** The offer waits for the owner.
- **A stored Upgrade of the release the desktop is now on becomes the Update.** After the image reaches 26.11, a
  26.11 snapshot found by a Check on 26.05 stays in the Upgrade slot until the next Check. `status()` offers such a
  pin as the Update (the newer of it and any stored Update) and never says "Upgrade to" the current release.
- **`infrastructure/README.md`'s Updates paragraph** stops naming releases: "the next release (26.05, then 26.11)"
  becomes "the next release".

## Files you OWN

- `apps/backend/src/modules/linux-apps/linux-app-updates.service.ts` and its spec
- In `apps/backend/src/modules/linux-apps/linux-apps.service.ts`: `parseProfileList` (to keep each element's locked
  commit) and the `InstalledApp` type; the controller route that runs an offer, if Rebuild needs its own
  `kind`
- `apps/core/src/modules/settings/UpdatesSettings.tsx`, `apps/core/src/modules/settings/updates.ts` and their tests
- The Updates paragraph of `infrastructure/README.md`
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/wiki/status.md`, `corpus/log.md`

## Files you must NOT touch

- The Nix pin (`infrastructure/nix/nixpkgs-pin.env`), the image, the boot scripts, the Wayland host
- Install, Remove, Free space and Go back, beyond what the shared rebuild step needs

## What to do

1. In the dev container, run the command `installed()` runs (`nix profile list --json`, with the service's Nix
   environment) and check that each nixpkgs element carries the commit it was built from, and under which key. If no
   element carries it, stop and report: the offer needs another source for that commit, and that is the owner's
   call.
2. Keep each profile element's locked commit in `parseProfileList`, with spec cases built from step 1's real output.
3. In the updates service: compute the `rebuild` offer, run it through the existing rebuild step, and re-slot a
   stored Upgrade of the current release, with spec cases for each (apps on an older commit, apps on the current
   one, a mixed profile, the stale Upgrade).
4. In the pane: the Rebuild row and its dialog, the dialog sentence in all three, and the summary line.
5. The README line.
6. Walk it in the dev container on the kept Nix volume, from a live desktop tab: carry the 26.05 pin into the
   registry the way Brief 170's walk did, install or keep two apps built on it, put the image pin on 26.11, restart.
   Updates shows Rebuild with the real version changes (Firefox 159 → 162). Close the apps, run it, and check the
   offer is gone and the pane shows the new versions. Note how long it took and Nix's peak memory. Then put the dev
   container back on its own pin.
7. `npm run version:bump -- --stage` before each commit.

## Acceptance

- `npm run check` exits 0, with the new spec cases.
- Step 1's finding, and step 6's walk: the offer appears with the installed-to-current versions, runs, and disappears; peak memory and
  time in the outcome.
- A desktop whose apps are on the current pin sees no Rebuild offer.
- The controller's image build passes. The outcome names the owner step: `node cli.ts imbatranim-os server`, with
  Brief 172.
- `bash corpus/lint.sh` is clean.
