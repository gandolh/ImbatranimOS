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
