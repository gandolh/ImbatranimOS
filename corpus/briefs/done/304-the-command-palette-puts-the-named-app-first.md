# Brief 304: The command palette puts the app you name first

**Depends on:** none.

**Builder:** Sonnet: one ordering shared by two places, and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Type "Media Player" into the command palette and press Enter, and Calculator opens. The palette lists what it found in
the order it found it, and Calculator comes before Media Player in that order. Start's search ranks the same results
by how well the name fits.

`apps/core/src/shared/components/CommandPalette.tsx` sets the answer of `searchAllSources` as it comes. Start puts it
through `rankApps` (`apps/core/src/shared/commands/coreSources.ts:76`, used in
`apps/core/src/shared/components/taskbar/StartMenu.tsx:150`). Calculator is found at all because
`apps/core/src/shared/commands/appsSource.ts` accepts letters that only come in the right order: "media player" can be
picked out of its name, description and keywords one letter at a time. `loose-match.mjs` shows that match, and that
`rankApps` puts it in the last tier and Media Player in the first.

A second thing puts an app too low. The add-ons' own commands are registered before the desktop's sources, so with
"terminal" typed, two switches of the Terminal can stand above the app Terminal, and Enter turns one of them. Read in
the code, not run.

## Decisions

All settled. None is open.

- **The palette uses the same order as Start.** The ordering part of `rankApps` becomes a function of its own in
  `coreSources.ts`, and both use it.
- **With something typed, apps come first in the palette,** then the other groups in today's order. With nothing typed
  the list stays as it is.
- **An app whose whole name is what was typed goes above one whose name only starts with it.** Without that, a Linux
  app named like a built-in one with a word behind it could still win.
- **The palette goes on showing every result.** Start's other rules stay Start's: at most five apps, no loose matches
  when a better one is there, one row for a path that is found twice.
- **`draw: no`:** no row, word or size changes. The order does, and it is the fault.
- **Stored data isn't touched.**

## Files you OWN

- `apps/core/src/shared/commands/coreSources.ts`, `apps/core/src/shared/commands/coreSources.test.ts`
- `apps/core/src/shared/components/CommandPalette.tsx`, `apps/core/src/shared/components/CommandPalette.test.tsx`

## Files you must NOT touch

- `apps/core/src/shared/components/taskbar/StartMenu.tsx`, `apps/core/src/shared/commands/appsSource.ts`,
  `apps/core/src/shared/commands/CommandSourcesRegistry.ts`, `apps/add-ons/`

## What to do

1. Write the palette's test: a loose match, a command of another group and the named app, in that order, and Enter.
   See it open the wrong one. The test replaces `coreSources` with an empty object today
   (`CommandPalette.test.tsx:11`), so it has to keep the real ordering.
2. Share the ordering and use it in the palette.

## Acceptance

- For every built-in app, its whole name typed into the palette puts that app first. One test goes through the list of
  installed apps, so a new app is in it by itself.
- The existing cases of `coreSources.test.ts` pass without a change to them.
- In the dev container, with the palette opened from the taskbar's Search button: "Media Player", Enter opens Media
  Player. "Terminal", Enter opens a Terminal. "calculator" typed into Start shows what it showed before.
- The spec `apps/core/e2e/palette.spec.ts` passes without a change to it.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`). `orderedApps` in `apps/core/src/shared/commands/coreSources.ts` holds the order. `rankApps`, which is
Start's, and the new `appsFirst`, which is the palette's, both use it. An app whose whole name is what was typed has a tier of its own above the
names that only start with it, in both places.

- **The palette's test keeps the real ordering now.** Only the search and the opening are replaced in `CommandPalette.test.tsx`.
- **One test goes through the list of installed apps** and types each whole name with a command of an add-on found first. Before the change it failed,
  as did the test with Enter, the one with more than five apps, and the one of the whole name in `coreSources.test.ts`.
- The cases of `coreSources.test.ts` that were there pass without a change to them, and so do Start's.

The walk in the built desktop, with `palette.spec.ts`, is in [the log](../../log.md), in the entry about the walk of briefs 295 to 333. The full
`npm run check` runs once, on the merged main.
