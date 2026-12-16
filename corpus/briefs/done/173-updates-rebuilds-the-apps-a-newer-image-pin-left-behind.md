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

## Outcome (2026-12-16)

Built in f84de523 (the locked commit), 1364d3ec (the offer and its run), 58357cf0 (the pane) and 685cc6f7 (the
README), versions 1.648.0 to 1.651.0. Ready for deploy.

- **Step 1:** in the dev container (Nix 2.31.5), every element of `nix profile list --json`, Xwayland's profile
  included, carries its commit under `url`: `github:NixOS/nixpkgs/<commit>?narHash=sha256-…`, beside `originalUrl`
  `flake:nixpkgs`. `parseProfileList` keeps it as `InstalledApp.commit`, null when the element has no locked nixpkgs
  url. The spec case is that output.
- **The offer:** `GET /linux-apps/updates` has a `rebuild` field: the current pin, with each installed app built from
  another commit, from its installed version (Brief 172's parser) to the version in the pin's list. Whether it exists
  is decided by commit, never by version. An app whose commit is unknown never counts, and an app on another commit
  that the pin's list lacks can't be rebuilt, so on its own it offers nothing.
- **Running it:** `POST /linux-apps/updates/move` with `kind: "rebuild"` and the current pin's commit. It runs the
  step Update and Upgrade run (`nix profile upgrade` of every installed app the list has, then Xwayland), now one
  method all three share. It makes no registry call and writes nothing to `pins.json`; if it fails, it rolls the
  profiles back. Afterwards it deletes the generations it replaced, keeping the one Go back returns to, and runs
  `nix store gc`, as a move does. Without that, the old builds (4.0 GiB in the walk) would stay until Free space.
- **The stale Upgrade:** one function decides what is offered, for the status and the move alike. A stored Upgrade of
  the release the desktop is on is offered as the Update, the newer of it and any stored Update, and never as
  "Upgrade to" the current release.
- **The pane:** the Rebuild row comes first, titled "Rebuild on NixOS 26.11, build 2320 (ff8c1669)". It drops the
  release line the other rows carry under their titles, which would repeat the title. The summary reads "Updates are
  available". Its dialog, "Rebuild Linux apps?", is the Update dialog's text with the new sentence and without "You
  can go back afterwards.". The Update and Upgrade dialogs gained the sentence too, after "can take a while". A
  finished job reads "Rebuilt on <snapshot>", a failed one "The rebuild failed".
- **The README** says "the next release" with no example, and one sentence names Rebuild.

**The walk**, in the dev container on the kept `/nix` volume, from a live desktop tab: Settings → Updates, the row's
Rebuild, then the dialog's Rebuild. Each screenshot was read.

- **Before:** the apps were on 2320, the image's pin. Updates showed no Rebuild ("You're up to date"; `rebuild` null).
- **The 26.05 pin**, carried in the way Brief 170's walk did it (pin file, system registry, package list, then a
  backend restart): Rebuild offered firefox 162.0 → 159.0, gimp 3.2.8 → 3.0.8 and libreoffice 26.8.3.1 → 25.8.5.2.
  That run took 122 s, received 1,372 MiB and peaked at 633 MiB of Nix RSS. Its clean-up freed 5,006 MiB (the 26.11
  builds), so the next run started without them in the store.
- **The image pin back on 26.11.2320**, then a restart: "Rebuild on NixOS 26.11, build 2320 (ff8c1669)", with firefox
  159.0 → 162.0, gimp 3.0.8 → 3.2.8 and libreoffice 25.8.5.2 → 26.8.3.1. No Linux app was open. The run took
  **180 s, received 1,298 MiB and peaked at 739 MiB of Nix RSS** (sampled every 2 s). The whole container, dev
  servers included, peaked at 1,298 MiB of anonymous memory. The nixpkgs source came from Nix's tarball cache (Brief
  170's walk fetched it); the first rebuild after a deploy also downloads it from GitHub. The clean-up freed 4,002 MiB
  (the 26.05 builds). The offer was then gone: the summary read "You're up to date" and the job line "Rebuilt on
  nixos-26.11.2320.ff8c1669a92f". Settings → Linux apps showed firefox 162.0, gimp 3.2.8 and libreoffice 26.8.3.1
  without a reload. Every profile element, Xwayland's too, is locked to ff8c1669.
- **The dev container is back on its own pin.** The pin file, both registries, `git-revision`, the package list (by
  its sha) and `pins.json` match the copies taken before. The profile holds the same store paths as before
  (generation 6 now, 4 before), and `/nix` is 5.25 GB, as before. The restart's index clean-up dropped a redundant
  copy of the image's own list under `pins/`.

Under the 1 GiB production cap, Nix's 739 MiB leaves no room for Firefox or LibreOffice, so the dialog's sentence is
the guard. The dev container has no memory cap, so the walk gives Nix's peak but doesn't show a Rebuild finishing
under 1 GiB.

**Checks run:** step 1 in the dev container; `check:fast` on the host after the changes (exit 0); the two backend
specs and the pane's tests in the container while building (exit 0); `npm run check` in the dev container with
Brief 171's adjustments, after the last code commit (exit 0). Tests went from 3559 to 3570: backend 1181 to 1190 in
84 suites (the parser 1, the updates service 8), core 986 to 988 in 94 files (the pane 2), the rest as Brief 168's
gate: backend e2e 226 in 20, the web workspaces 2154 in 203 files. ESLint on the host over the brief's files (exit 0;
10 warnings, four of them new: the `!` on the button lookups in the two new pane tests, as the file already does). The walk above. `bash corpus/lint.sh` (exit 0).

**Checks skipped:** the production image build and its health check, which are the controller's step. In the image,
the backend starts; signed in, `GET /api/linux-apps/updates` returns the key `rebuild` (null on an empty profile); and
the same call without a session is refused.

**Owner steps:** in the OS checkout `npm run docs --workspace apps/docs`, then, from the vps-deploy checkout,
`node cli.ts imbatranim-os all`, once with Briefs 168, 172, 174 and 175, after the image build. On the deployed
desktop, if the Linux apps are still on 26.05, Settings → Updates shows Rebuild: close the Linux apps and run it.
