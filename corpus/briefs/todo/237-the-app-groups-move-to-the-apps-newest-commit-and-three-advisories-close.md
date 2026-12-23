# Brief 237: The app groups move to the apps' newest commit, and three advisories close

**Depends on:** none. imbatranim-apps `3d8f109` is pushed.

**Builder:** Opus: a trial install of four groups in the running OS, and one dependency a major version apart.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 by the brief run's controller. The pins and the lockfile were read that day; nothing was installed or
run. Line numbers are from that day.

## Context

1. **The apps in the Marketplace are old.** `marketplace/accessories.json` and `marketplace/imbatranim-office.json` pin
   imbatranim-apps `58482b5`, set on 2026-11-19. `marketplace/developer.json` and `marketplace/games.json` pin
   `afd1bcc`, set on 2026-12-11, and `marketplace/verified.json` names `58482b5`. The apps repo has 56 commits since
   the older pin:
   Node 26.15.0, security updates, its house-style, and its briefs 28 to 39. Four of them repair what a person loses
   today: Sheets saves every cell as it is shown (36) and keeps widths, merges and hidden columns (38), text typed on a
   PDF is saved whole, ș and ț included (37), and a browser's bookmarks import whole (39). Until the pin moves, an
   install from the Marketplace builds the old apps.
2. **Three advisories.** `npm audit --omit=dev` names three packages that `corpus/log.md` doesn't list yet:
   - **axios**, GHSA-6746-99mh-37fc, from 1.7.6 up to 1.21.0. Here 1.20.0, `apps/core`'s own dependency (`^1.15.2`).
   - **dompurify**, GHSA-hrxw-jjj6-2g2j, below 3.5.0. Here 3.4.15, which `monaco-editor` pins exactly.
   - **parse5**, GHSA-wp8c-jm64-5g84, from 7.0.0 up to 8.1.1. Here 7.3.0, under `cheerio`, `hast-util-raw`,
     `parse5-htmlparser2-tree-adapter`, `parse5-parser-stream` and the copy of `cheerio` in Docusaurus's blog plugin.
     The 8.0.1 under `jsdom` is a development dependency.

   The `domutils` advisory is older and stays as `corpus/log.md` says.
3. **A comment in the wrong place.** In `apps/backend/src/modules/files/trash.service.ts:69-75` the line "Whether
   anything, a dangling link included, has this path." stands above `climbsOut`. It belongs to `exists`.

## Decisions

All settled. None is open.

**The pin**

- **All four groups and `verified.json` move to `3d8f109`,** written as the full 40 characters. It is the last apps
  commit that changes code; the one after it is notes only. `scripts/verified-sync.mjs` writes `verified.json`.
- **Each catalog file is its template with the pin.** The apps repo keeps them in `os/descriptor.template.json` (Office)
  and `<group>/os/descriptor.template.json`. Compare each with the OS's file and carry over every difference: the list
  of apps, entries, styles, descriptions, capabilities, the build and server commands. The commit message says what
  changed, or that nothing did.
- **The kit stays as it is.** The templates say which `sharedKit` they need; if one asks for more than this repo's
  `SHARED_KIT_VERSION`, stop and report: that is another brief.
- **One commit for the pin,** with its version bump.

**The advisories**

- **axios goes to 1.21.0 or later** inside its range, with `npm update axios`.
- **dompurify:** an override under `monaco-editor` to `^3.5.0`. Monaco cleans the HTML of its hovers with it. Run the
  editor's tests and open the code editor in the walk: a hover and a problem marker still show.
- **parse5:** find out first who needs it at run time (`npm ls parse5 --omit=dev`, then who needs `cheerio` and
  `hast-util-raw`). Then try an override to `^8.1.1` for those dependants, with the docs build, the gate and the forced
  tests. The apps repo made the same step in its commit `07be3ad`. If a dependant breaks with 8, keep 7.3.0 for that
  one alone and write into `corpus/log.md` what was tried, what broke, and whether the path can be reached with text
  that isn't this repo's own.
- **Remove nothing by editing the lockfile.** If an entry you didn't mean to touch disappears, stop and report.
- **One commit for the advisories,** with its version bump, after the pin's.

**The trial**

- **In the dev container, from this checkout,** with a throwaway home. The four groups are installed from the
  Marketplace, as a person does it: the OS clones the apps repo at the pin and builds it. That needs the network.
- **What is tried in the running OS,** each with no error in the console:
  - **PDF:** type "Ștefan Țăran" into a text box and into a form field, save, open the file again. Every letter is
    there.
  - **Sheets:** an `.xlsx` with a merged heading, a hidden column, a wide column and a frozen row: open, save, open
    again. A `.csv` with a date: the same.
  - **Bookmarks:** import a browser's export with a folder inside a folder and a name longer than 200 characters.
  - **Todo:** rename a list.
  - **Games and Developer:** one app of each opens and takes a key.
- **An install from before the move is tried too.** Install the groups at the old pins first, in the same home. After
  the move, do what the Marketplace offers for them, an update or a new install, and say which it was. The files the
  apps keep in the home are still there afterwards.

## Files you OWN

- `marketplace/accessories.json`, `developer.json`, `games.json`, `imbatranim-office.json`, `verified.json`, and
  `marketplace/README.md` where a name or description changed
- `package.json` (the overrides and the version), `package-lock.json`, `apps/core/package.json` if axios's range moves
- `apps/backend/src/modules/files/trash.service.ts`: the one comment
- `corpus/`: the log, `wiki/status-imbatranim-apps.md`, and the wiki page on dependencies if there is one

## Files you must NOT touch

- The apps repo: read it, change nothing there
- `marketplace/hollow.json`: another repo's pin
- The container and its volumes beyond `docker start` and `docker stop`

## What to do

1. Read `corpus/wiki/imbatranim-apps-group-recipe.md`, `status-imbatranim-apps.md` and the apps repo's `os/README.md`.
2. Compare the four templates with the four catalog files. Write the differences down before you change anything.
3. The old install in a throwaway home, then the pin, then the update and the trial. Pictures of each app, looked at.
4. The comment, in the pin's commit.
5. The advisories, one package after the other, each with its tests before the next. `npm audit --omit=dev` before and
   after, both outputs kept in your scratch folder.
6. The full gate in the container, the forced tests and the backend's e2e, once, after the last change.

## Acceptance

- The four catalog files and `verified.json` name `3d8f109`, and each catalog file equals its template with the pin.
- In the running OS the four groups install at the new pin, an older install comes to the new pin with its files kept,
  and every line of the trial holds.
- `npm audit --omit=dev` names none of the three advisories. For one that is left, the log says what was tried, what
  broke and why it can't be reached.
- `npm run check` exits 0 in the container, the forced tests pass, the backend's e2e passes.
- Deploy step: `node cli.ts imbatranim-os all`, the owner's. In the image: install Office and type ș in a PDF.
