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
