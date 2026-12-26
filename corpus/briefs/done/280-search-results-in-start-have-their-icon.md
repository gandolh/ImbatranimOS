# Brief 280: Every result in Start's search has its icon

**Drawing:** design/280-search-results-in-start-have-their-icon/, approved 2026-12-25. Where a number here and the
drawing differ, the drawing wins.

**Depends on:** none. Not beside 279, which moves the tile this uses.

**Builder:** Sonnet: one lookup and one list.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Search in Start for a file or for "screen reader" and the result has an empty white tile where its icon should be.
Only apps have one. After this a file shows its own icon, and a command shows the icon of the app it belongs to.

`apps/core/src/shared/components/taskbar/StartMenu.tsx:294-307` looks an icon up only for a result of the group
"Apps". So files, recent files, the Terminal's two switches and the commands of Marketplace apps all get the tile with
nothing in it. The todo names only the two switches. Seen by the builder of brief 232; the rest is read in the code.

## To draw first

Start's search with one query that gives an app, a folder, a PDF, a recent file and the Terminal's "Screen reader
support in the Terminal". Today and after, under our own set and under Fluent, in light and dark, and at phone width.

## Decisions

All settled. None is open.

- **A file or folder gets the picture the desktop gives it:** `entryGlyph` in
  `apps/core/src/shared/components/desktop/entryGlyph.ts`, a line icon with our own set and the theme's picture under
  a theme. Two rules for one file would drift.
- **A command gets the icon of the app that declared its source,** because that is where the command acts. The shell
  knows the app for built-in and Marketplace sources, so an app writes nothing new and the kit's `CommandItem` stays
  as it is.
- **A recent file is looked up by its kind like any other file** in the search. Under "Recent" in Start it goes on
  showing the app that opens it: there it stands for "go on with it", and here for the file. Both are meant.
- **The picture is asked for at 28 px.** `entryGlyph` always asks for 40 today, so it takes a size.
- **Behind a theme's picture there is no tile,** as in the drawing.
- **A result with neither keeps a tile with a magnifier,** not an empty one.
- **The order, the words and the rows' height stay.**

## Files you OWN

- `apps/core/src/shared/components/taskbar/StartMenu.tsx` and its tests
- `apps/core/src/shared/components/desktop/entryGlyph.ts` (the size)
- `apps/core/src/shared/commands/CommandSourcesRegistry.ts`, `apps/core/src/shared/commands/coreSources.ts`,
  `apps/core/src/manifest.ts` (which app a source belongs to)

## Files you must NOT touch

- `packages/ui/src/commandSource.ts`, `apps/core/src/shared/components/CommandPalette.tsx`, `apps/add-ons/`

## What to do

1. Build it as drawn.
2. Turn a Marketplace app with commands off and on: its results and their icon go and come back.

## Acceptance

- The built page is captured beside the pictures in `design/280-search-results-in-start-have-their-icon/`, and the
  outcome names every difference.
- The icons on the desktop are the same before and after, although `entryGlyph` changed.
- The built search matches the approved drawing in the captures.
- `apps/core/src/shared/commands/coreSources.test.ts` passes unchanged.
- With twelve results of files under Fluent, each picture is asked for once, by the browser's network log.
- `npm run check` exits 0.

## Outcome (2026-12-26)

Built as drawn, 1.817.0. In Start's search a file has its own icon, a command the icon of the app it acts in, and what has neither a
magnifier. No tile is empty. Ready for deploy (`server`).

- **Where things are.** `ResultTile` in `StartMenu.tsx` picks the icon. `entryGlyph` takes a size, 40 by default, and Start asks for 28.
  `registerCommandSource` takes the id of the app that declared the source, `manifest.ts` and `registerAppSources` pass it, and
  `appOfItem` gives it back for a result. It finds the source by the same rule as `activateItem`, so the icon is of the app that the
  click acts in.
- **Two files more than the brief lists:** `filesSource.ts` and `recentFilesSource.ts` export the function that reads a result's id. Start
  would have needed a second copy of the format otherwise.
- **A recent folder** (a repository that Git GUI worked in) is drawn as a folder. The id doesn't say so, Start's own list of recent files does.
- **Tests first,** each red on the old code: `StartMenu.test.tsx` (a result of each kind has its icon; twelve PDFs under Fluent ask for one
  picture, in size 32, and draw it at 28 px), `entryGlyph.test.tsx` (a size of its own beside the desktop's), and
  `CommandSourcesRegistry.test.ts` (the Terminal's switches, an installed app's commands, and none after it is gone).
- **Each rule broken once, and seen by a test** (8): no app for a command, no magnifier, a recent folder as a file, the desktop's size in
  Start, a size that is ignored, one picture kept for both sizes, no app given by `manifest.ts`, and none by `registerAppSources`.
- **Beside the drawing:** the search for "screen" under the three sets, light and dark, at 1280 and at 390 px and at twice the size, 18
  pictures. 14 are the drawing's to the pixel. In the other four under 0.04% of the pixels differ by a shade no eye sees (at most 14 of 255
  levels), the browser's rounding.
- **The desktop before and after,** with a folder and four files on it, under the three sets, light and dark: the same to the pixel.
- **Twelve results of files under Fluent** (four PDFs, three workbooks, three Markdown files, two archives): the browser asked for four
  pictures, each once, and for none on a second search.
- **An app with commands, off and on:** an invented app was put into the registry of the open page, with a command source as a
  Marketplace app has, and its row in Settings was clicked. Its result went and came back with its icon. No real Marketplace app was
  installed for this.

`coreSources.test.ts` passes unchanged. The full `npm run check` runs once, after the last of the briefs 278 to 281; its result is in the
outcome of 281.
