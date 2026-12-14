# Brief 170: The Linux apps move to NixOS 26.11 before 26.05 ends

**Depends on:** nothing. Build it before 2026-12-31, and deploy it together with Brief 169: both rebuild the image.

**Builder:** Opus: a package set for every Linux app changes at once, and the proof is in windows, not tests.

**Before you start:** run `brief-board guide`.

## Context

Every Linux app on the desktop (Firefox, GIMP, LibreOffice and the rest) comes from one pinned set of packages, NixOS 26.05. It gets no more security fixes after 2026-12-31. The Firefox in our pin is already three versions behind, and it opens any page you point it at. This brief moves the pin to NixOS 26.11.

## What changes

`infrastructure/nix/nixpkgs-pin.env` holds the pin, and nothing else repeats it.

| | Now | To |
|---|---|---|
| `NIXPKGS_RELEASE` | `nixos-26.05` | `nixos-26.11` |
| `NIXPKGS_SNAPSHOT` | `nixos-26.05.13446.7dcdd87373d7` | `nixos-26.11.2099.66c57d832198` |
| `NIXPKGS_COMMIT` | `7dcdd87373d72e7a2173e4db02e20d3d7f495cfd` | `66c57d8321982360dbdfea29dc7815778ae28b97` |
| Firefox | 159.0 | 162.0 |
| GIMP, LibreOffice, Mesa | | 3.2.8, 26.8.3.1, 26.3.2 |

## Decisions

All settled. None is open.

- **Take the newest 26.11 snapshot on the day you build**, if there is a later one. The comment at the top of the pin file says how to read it. The row above was the newest on 2026-12-12.
- **The image's pin wins over an older one a running desktop chose in Settings.** The code does that already (`pins.ts`); this brief only checks it across a release change, which hasn't happened before.
- **Old packages go after the new ones work**, by the clean-up the desktop already has. Nothing deletes the `/nix` volume.
- **The tests' made-up pins stay on 26.05.** They are examples.
- **If one app is broken in 26.11**, note it and move on; an app that no longer opens at all, out of the ones the desktop installs by default, stops the move.

## Files you OWN

- `infrastructure/nix/nixpkgs-pin.env`
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/wiki/status.md`, `corpus/log.md`
- The default apps' list, only if a package was renamed

## Files you must NOT touch

- The Wayland host and its vendored `smithay`, the Node side of the image (Brief 169), `apps/backend/src/modules/linux-apps/` unless the release change shows a fault

## What to do

1. Read the 26.11 release notes for renamed or removed packages, against the base profile and the apps the catalog offers by default.
2. Move the pin. The image build checks that the snapshot and the commit agree; that build is the controller's.
3. In the dev container, sync the pin in and rebuild the profile on the existing Nix volume, as a running desktop would. Write down how long it took, how much it downloaded, and the volume's size before and after the clean-up.
4. Open each default app once: window, keyboard, a file opened and saved, close. Firefox plays a video and prints a page to PDF.
5. `npm run version:bump -- --stage` before the commit.

## Acceptance

- `npm run check` exits 0.
- Step 4's list, app by app, with the version each one shows.
- Memory with Firefox and LibreOffice open, before and after the move. More than a fifth extra goes in the outcome as a question of its own, since the container has a memory cap.
- Settings, Updates offers a later 26.11 build when there is one, and not 26.05.
- The controller's image build passes. The outcome names the owner step: deploy `imbatranim-os`, and how long the first start takes while the apps rebuild.
- `bash corpus/lint.sh` is clean.

## Outcome (2026-12-14)

Built in 0f6e67ec, version 1.630.0. Ready for deploy, once with Briefs 169 and 171.

- **The pin** is `nixos-26.11.2320.ff8c1669a92f`, commit `ff8c1669a92f2e940794464130164ea73ed8c9a6`: the newest 26.11
  snapshot on 2026-12-14, checked again at 21:30, and its `git-revision` is that commit. The table's 2099 was the newest
  on the morning of 2026-12-12; 2320 came out that evening.
- **The release notes**, read against the base profile and the apps: nothing the desktop installs was renamed or
  removed. `gimp2` is gone (`gimp` is GIMP 3), `libreoffice-fresh` and `libreoffice-still` are gone (`libreoffice` and
  `libreoffice-qt` stay), and `gtk2` is marked broken until 27.05 removes it. The base profile keeps its attributes
  (`dejavu_fonts` 2.37, `glibcLocalesUtf8` 2.42 to 2.44). Firefox no longer allows a silent downgrade (see Go back).
- **No default apps' list changed: there is none.** The desktop installs only the base profile and, with the first app
  that speaks X11, Xwayland. The walk took the brief's three, Firefox, GIMP and LibreOffice, and Xwayland, installed
  from the Linux apps pane on 26.05 first (downloads of 446, 597 and 165 MiB, in 91, 51 and 54 s).

**The apps on 26.11**, in the dev container, each launched from a desktop tab and driven by its keyboard. The versions
are each binary's own `--version`:

| App | 26.05.13446 | 26.11.2320 | The walk on 26.11 |
|---|---|---|---|
| Firefox | 159.0 | 162.0 | Opened `page.html` from the home, saved the page with Ctrl+S, played a WebM (the time ran and looped at 960x540), printed the page to a PDF with Ctrl+P (28,531 bytes), closed; every process gone |
| LibreOffice Writer | 25.8.5.2 | 26.8.3.1 | Opened `doc.odt`, typed at its end, saved with Ctrl+S (the text is in `content.xml`), closed |
| GIMP | 3.0.8 | 3.2.8 | Opened `image.png`, exported it under a typed name with Ctrl+Shift+E (a PNG), closed |
| Xwayland | 24.1.14 | 24.1.15 | Firefox started from a Terminal with `MOZ_ENABLE_WAYLAND=0` showed through it on X0, closed |

In the apps' closure glibc went from 2.42 to 2.44 and `mesa-libgbm` from 26.0.3 to 26.1.3 (the profile takes only
Mesa's libgbm; `mesa` is 26.3.2 at the pin). The kept volume's base profile is still DejaVu 2.37 and the 2.42 locale
archive, which glibc 2.44 reads: `en_US.UTF-8` sets with no error. LibreOffice 26.8 and GIMP 3.2.8 each show a welcome
dialog on their first start.

**Memory** with Firefox (`page.html`) and Writer (`doc.odt`) open, 30 s after both opened, three runs after a first
start: PSS summed from `smaps_rollup` over each app's processes.

| | 26.05 | 26.11 |
|---|---|---|
| Firefox | 443.4, 443.6, 444.2 MiB (8 processes) | 444.3, 442.8, 445.5 MiB (7) |
| Writer | 297.0, 297.2, 297.2 MiB (2) | 308.6, 296.2, 295.6 MiB (2) |
| Both, mean | 740.9 MiB | 744.3 MiB |

+0.5%, far under a fifth. The Wayland host went from 31.9 to 31.0 MiB beside them, Xwayland from 11.4 to 10.6.

**The rebuild**, on the kept `/nix` volume, through Settings → Updates' own routes from a live tab. The image's pin was
put into the container by hand each time (pin file, system registry, package list, as `setup-image.sh` bakes them),
and the backend restarted, as at a container start:

- **The image's pin wins across a release change.** On the empty volume, Check on 26.05 found 26.05.15885 and
  26.11.2320, and Update moved the pin to 26.05.15885. With a 26.11.2099 image pin the backend logged "The image's pin
  nixos-26.11.2099.66c57d832198 is not older than the moved nixos-26.05.15885.d80303f81960", emptied the user registry
  and dropped Go back. `pins.ts` orders by release before build, and 26.11's build numbers are lower than 26.05's.
- **Updates offers a later 26.11 build, and not 26.05.** With the 26.05 apps installed and the 26.11.2099 image pin,
  Updates showed 2099 as current and hid the 26.05.15885 offer an earlier check had found; Check offered 2320 as an
  Update.
- **The Update to 2320** (`nix profile upgrade` of the three apps, then Xwayland, then the old generations and
  `nix store gc`) took 8 min 24 s and the container received 1,488 MiB, the nixpkgs source from GitHub included.
  The job's log keeps only its last 64 KB, so Nix's "will be fetched" line was lost. Nix peaked at 754 MiB RSS.
- **`/nix`:** 4.21 GiB before; 8.66 GiB after the job, holding both releases' apps (the 26.05 generation stays for Go
  back; the job's collection freed 405 MiB); 4.90 GiB after Free space, which freed 3,793 MiB.
- **The deploy's pin, 2320:** "not older than the moved nixos-26.11.2320", the user registry emptied, Go back dropped.
  Check then said "nixos-26.11.2320.ff8c1669a92f is the newest" and "nixos-27.05 isn't out yet": nothing offered.

**The first start after the deploy rebuilds nothing.** Boot never downloads, so it takes as long as any start, and
the installed apps stay on 26.05 (Firefox 159) until an Update or Upgrade from Settings. With the image on the
newest snapshot, Check offers nothing until 26.11's channel moves past 2320. To move them at once, close the Linux
apps and take Settings → Updates → Check → Upgrade to NixOS 26.11 before the deploy. The image's pin then wins at
the first start if it is at least as new, and Free space clears 26.05. Whether the Updates page should offer that
rebuild itself is the owner's question on the ticket. Under the production cap, close Firefox and LibreOffice before
any Update: Nix's 754 MiB beside them would reach the cap, and the apps are the first to be killed.

**Go back and Firefox:** 26.11's Firefox wrapper no longer sets `MOZ_ALLOW_DOWNGRADE`; the release notes say the
older wrappers did, and the 26.11 one here doesn't. A Go back between two 26.11 builds with different Firefox versions
would meet Firefox's older-version prompt for its profile.

**Noticed, not changed** (`linux-apps/` is outside this brief):

- The pane shows no version for GIMP and LibreOffice: `parseProfileList` reads the first store path,
  `gimp-3.0.8-man` and `libreoffice-25.8.5.2-wrapped`.
- After an image moves the pin, an Update offer compares the old pin's list with the new one, not with what is
  installed. On 2099 with the 26.05 apps it read "3 rebuilt, no changes" while Firefox went from 159 to 162.
- A Check made on 26.05 keeps its 26.11 find in the Upgrade slot after the image moves to 26.11, until the next Check.
- `infrastructure/README.md` still gives "26.05, then 26.11" as Check's example.

**The dev container** carries the 2320 pin by hand in `/etc/nix` and `/usr/share/imbatranim/nix` until its image is
rebuilt, and keeps the three apps on 26.11 in its `/nix` volume (4.90 GiB). The walk's files are gone from its home.

**Checks run:** `npm run check` in infrastructure-dev-1 on Node 26.15.0 with Brief 171's four adjustments (exit 0;
3545 tests, as Briefs 169 and 171: backend 1178 in 84 suites, its e2e 226 in 20, the web workspaces 2141 in 201
files. The backend's ran; turbo replayed the 17 web test tasks from its cache, since the pin touches no TypeScript),
the cross-release check and the rebuild above, the app walk on 26.05 and 26.11, memory before and after,
`bash corpus/lint.sh`. **Checks skipped:** the production image build, with its check that the snapshot and the
commit agree, and its health check: the controller's step. **Owner steps:** from the vps-deploy checkout,
`node cli.ts imbatranim-os all`, once for Briefs 169, 171 and 170 together, after the image build; the Linux apps'
Upgrade as above.
