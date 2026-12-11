# Brief 161: The Files icons view never scrolls sideways

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one measurement fix in the file manager, with a unit test and a browser spec.

Filed 2026-12-11 from the "Files on the desktop" item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md).

## Context

In icons view the column count is `gridColumns(listPane.width)` (`FileManager.tsx:756-757`), and `listPane` is the
size of the listing div inside the both-ways scroller. That div is as wide as the larger of the scroller and its own
grid, and `FileGrid` adds 8 px of padding (`p-1`) around rows of 96 px tiles. Two faults follow:

1. `gridColumns` (`lib/fileSort.ts:78`) divides the whole width by `TILE_WIDTH` and ignores the 8 px padding, so a
   scroller `96n + 1` to `96n + 7` px wide gets `n` columns that need `96n + 8` px: a few px of sideways scroll.
2. The measured width is the listing's, which the grid itself can push out, so a grid that was once wide keeps its
   column count after the window narrows.

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- The icons view never scrolls sideways at any window width. The column count comes from the scroller's own client
  width, not a width the listing pushes out. The list and details views keep their own sideways scroll where today's
  design gives them one.
- Tiles keep their 96 px width and today's gaps; only the number of columns and the leftover space change.
- Tests that fail on today's code: a unit test of `gridColumns`, and `apps/core/e2e/filesIcons.spec.ts`, which opens
  Files in icons view and sizes the window so its content width is 96 x 6 + 1, 2, 4, 6 and 8 px, asserting
  `scrollWidth <= clientWidth`.

## Steps

1. Write the unit test and the e2e, see them fail.
2. `GRID_PADDING` in `lib/fileSort.ts`; `gridColumns` subtracts it; `FileGrid` uses it for its padding.
3. In `FileManager.tsx` measure the scroller's viewport (a ref callback that sets `viewportRef` and attaches
   `useElementSize`) instead of the listing.
4. Walk 1280x800 Apricot light, Files in icons view at a failing width, before and after.

## Files you OWN

- `apps/add-ons/file-manager/src/FileManager.tsx`, `components/FileGrid.tsx`, `lib/fileSort.ts`, `lib/fileSort.test.ts`.
- `apps/core/e2e/filesIcons.spec.ts`.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [x] At content widths 96 x 6 + 1 to + 8 px the icons view's scroller has no sideways overflow.
- [x] The new unit test and e2e fail before and pass after.
- [x] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- imbatranim-apps must be pushed to afd1bcc first (main pins it), the `kit:sync` to `37d1bbeb` from brief 160 done if
  not yet, then `node cli.ts imbatranim-os server` from vps-deploy. This brief changes no kit code.

## Outcome (2026-12-11, 1.591.0, ready for deploy)

`gridColumns` now subtracts `GRID_PADDING` (8 px, also `FileGrid`'s padding), and `FileManager` measures the scroller's
viewport instead of the listing, so a grid that was once wide no longer holds its column count after the window
narrows. The unit test and `e2e/filesIcons.spec.ts` (desktop-1280) failed first on the old code (scrollWidth 583 over
clientWidth 577) and pass. Walk 1280x800 Apricot light, window 614 px wide: before shows six columns and a sideways
scrollbar, after five columns and none; I looked at both. Shots: `os-briefs-2026-12-08/icons-view/shots/{before,after}/`.
Owner steps: push imbatranim-apps to afd1bcc; `kit:sync` to `37d1bbeb` (brief 160) if not done; then
`node cli.ts imbatranim-os server` from vps-deploy. No kit code changed.
