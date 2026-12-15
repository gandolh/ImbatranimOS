# Brief 172: The Linux apps pane reads every app's version

**Depends on:** nothing. Brief 173 builds on it.

**Builder:** Sonnet: one parser and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-15 from the todo
[the-linux-apps-pane-shows-gimp-and-libreoffice-versions](../../todos/the-linux-apps-pane-shows-gimp-and-libreoffice-versions.md).

## Context

The Linux apps pane shows no version for GIMP or LibreOffice. `parseProfileList` in
`apps/backend/src/modules/linux-apps/linux-apps.service.ts` reads the version from the first store path of each
profile element (`e.storePaths[0]`, then `/-(\d[^-]*)$/` on its basename). For these two apps that first path is an
extra output or a wrapper, `gimp-3.0.8-man` and `libreoffice-25.8.5.2-wrapped`, so the match finds nothing. Firefox's
first path is the package itself, which is why it shows a version. Found on Brief 170's walk, 2026-12-14.

The Updates offer compares installed versions too (`linux-app-updates.service.ts`, `offer()`), so it gains from the
same fix.

## Decisions

All settled. None is open.

- **Read every store path, not only the first.** Strip the store hash from each basename, then a known output or
  wrapper suffix (`-man`, `-wrapped`, `-bin`, `-dev`, `-doc`, `-lib`, `-out`), then take the version with the same
  `-(\d[^-]*)$` match. Prefer the path whose name, once stripped, is the package's own name and version; else the
  first path that yields a version.
- **An app whose paths yield no version still shows none**, as today. No guessing from the attribute name.

## Files you OWN

- `parseProfileList` and any helper it needs, in `apps/backend/src/modules/linux-apps/linux-apps.service.ts`
- Its tests in `apps/backend/src/modules/linux-apps/linux-apps.service.spec.ts`
- `corpus/wiki/status-linux-apps-layer.md` (one line), `corpus/log.md`

## Files you must NOT touch

- The rest of `linux-apps.service.ts`, `linux-app-updates.service.ts`, the pane's code in `apps/core/`
- The Nix pin, the image, the Wayland host

## What to do

1. Add test cases to the spec with real store-path shapes: GIMP's (`/nix/store/<hash>-gimp-3.0.8-man` first, then
   `<hash>-gimp-3.0.8`), LibreOffice's (`<hash>-libreoffice-25.8.5.2-wrapped` alone), Firefox's (the package first),
   and an element with no versioned path. They fail before the fix.
2. Change the parser as the decisions say. The tests pass.
3. In the dev container (infrastructure-dev-1, on the kept Nix volume), open Settings → Linux apps and check GIMP and
   LibreOffice show their versions. Note the versions in the outcome.
4. `npm run version:bump -- --stage` before the commit.

## Acceptance

- The new spec cases pass, and `npm run check` exits 0.
- The pane in the dev container shows a version for GIMP, LibreOffice and Firefox.
- The outcome names the owner step: `node cli.ts imbatranim-os server` (the image carries the backend). It can go out
  with Brief 173.
- `bash corpus/lint.sh` is clean.

## Outcome (2026-12-15)

Built in f247e16d (1.638.0). Ready for deploy.

- `parseProfileList` reads every store path of an element through a small helper, `versionOfStorePaths`: it drops the
  store hash and a known output suffix (`-man`, `-wrapped`, `-bin`, `-dev`, `-doc`, `-lib`, `-out`), takes the version
  with `-(\d[^-]*)$`, returns the first path with no suffix (the package itself), else the first path that yields a
  version. An element with no versioned path still shows none.
- Three spec cases in `linux-apps.service.spec.ts`: GIMP (`-man` first, then the package), LibreOffice (`-wrapped`
  alone), Firefox plus an element whose paths carry no version and one with no paths. Backend tests 1178 before, 1181
  after.
- **The pane**, in the dev container on the kept Nix volume (NixOS 26.11 apps): Settings, Linux apps, Installed shows
  firefox 162.0, gimp 3.2.8 and libreoffice 26.8.3.1 (a headless Chromium, read from the screenshot and the rows'
  text; `/api/linux-apps/installed` returns the same).
- **The gate** ran once for 172, 174 and 175, after the last code commit (ca76e446), in the dev container: see Brief
  175's outcome for the counts. Exit 0.
- **Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os server`, once for 172, 174 and 175 together
  (and 173 when it lands), after the image build.

