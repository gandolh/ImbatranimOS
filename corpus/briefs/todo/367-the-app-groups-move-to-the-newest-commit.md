# Brief 367: The app groups move to the apps' newest commit

**Depends on:** none. Better after the open briefs of imbatranim-apps, so that one move brings them all.

**Builder:** Opus: a trial install of four groups in the running desktop, older installs included.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

The Marketplace builds Office, Accessories, Developer and Games from a commit of imbatranim-apps that this repo names.
That commit is from 2026-12-23, and the apps have been repaired in many places since. Until the four files name a
newer commit, every install builds the old apps.

There is no todo card. It was found on 2026-12-29 while the todos were sorted.

- `marketplace/accessories.json`, `marketplace/developer.json`, `marketplace/games.json`,
  `marketplace/imbatranim-office.json` and `marketplace/verified.json` name `3d8f109`, set by brief 237.
- On 2026-12-29 the newest commit of imbatranim-apps is `3fa2cb3`, 42 commits later. They hold its briefs 30 and 40 to
  66. Most of them make Sheets keep what a file has: links, array formulas, theme colours, print settings and locks.
  Git opens the right file in Compare with HEAD.
- On that day each of the four files is its template in imbatranim-apps with the commit filled in, and nothing else
  differs. The one difference that brief 237 left, `server.install` of Office, is in the template now.
- A todo in imbatranim-apps, `git-what-the-compare-brief-left`, waits for a walk of Git with the new commit.

## Decisions

All settled. None is open.

- **The newest commit of imbatranim-apps' `main` on the day this is built,** written with all 40 characters, in all
  five files. If it isn't on the public repository yet, stop and say so, because an install clones from there.
- **Each catalog file is its template with the commit.** Compare them again that day and carry over every difference.
  The commit message says what changed, or that nothing did.
- **`scripts/verified-sync.mjs` writes `marketplace/verified.json`.** Nobody edits it by hand.
- **The kit stays as it is.** If a template asks for a higher `sharedKit` than `SHARED_KIT_VERSION` in
  `packages/ui/src/sharedKit.ts`, stop and report. That is another brief.
- **`source.repo` of Office keeps its older name,** as its template has it.
- **An older install is tried too,** because that is what a person has. They press Update.
- **Stored data stays as it is.** What the apps keep in the home is the same afterwards.

## Files you OWN

- `marketplace/accessories.json`, `marketplace/developer.json`, `marketplace/games.json`,
  `marketplace/imbatranim-office.json`, `marketplace/verified.json`
- `marketplace/README.md`, where a name or a description changed
- `corpus/wiki/status-imbatranim-apps.md`: the paragraph about the pin

## Files you must NOT touch

- imbatranim-apps: read it, change nothing there
- `marketplace/hollow.json`, which names another repo
- `packages/ui/`, `package-lock.json` (but for the version of the commit)

## What to do

1. Read `corpus/wiki/imbatranim-apps-group-recipe.md`, `corpus/wiki/status-imbatranim-apps.md` and brief 237 in
   `corpus/briefs/done/`, whose outcome says what the console prints at the old commit already.
2. Before the change, write down: the newest commit and that the public repository has it, the commits since
   `3d8f109`, the differences between the four templates and the four files, `sharedKit` in each template, and any
   capability or icon that is new.
3. In the dev container, with a throwaway home, install the four groups at the old commit. Make a list in Todo, a
   bookmark and a saved spreadsheet.
4. Move the five files. Press Update on each group, and compare what the apps keep in the home before and after.
5. Install the four groups in an empty home too, and go through the trial below. Look at a picture of each app.

## Acceptance

- The five files name the same commit, and no file under `marketplace/` names `3d8f109` any more. `npm run
  verified:sync` with `--check` finds nothing.
- Each catalog file equals its template with the commit filled in.
- An older install says "An update is available", comes to the new commit with Update, and what its apps keep in the
  home is byte for byte the same. The four groups install in an empty home.
- The trial, with no error in the console that the old commit doesn't print too:
  - Sheets: a workbook with a link in a cell, an array formula, a coloured tab, hidden gridlines, a print area and a
    locked sheet is opened, saved and opened again, and has them all.
  - Docs opens and saves a document, and PDF saves a typed "Ștefan Țăran" that is there when the file is opened again.
  - Git: with the folder `proj` given to it, Compare with HEAD in `proj/sub` opens the right file. With `proj/sub`
    alone given, the outcome says what a person sees. That answers the open point of the todo in imbatranim-apps.
  - Todo, Bookmarks, REST Client, Minesweeper and Solitaire open and take a key.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
