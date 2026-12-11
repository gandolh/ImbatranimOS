# Brief 148: The palette's rows take a finger and a long path stays in its row

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one shell surface.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S11 (rank 17 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

In the command palette (`apps/core/src/shared/components/CommandPalette.tsx`) result rows are 42 px on a touch
screen; a long file path runs past its row, so the results scroll sideways (377 px in 354 at 390); the field is 20 px
tall in its band.

Shot: `shots/phone-390-dark/palette.png`.

## Decisions

None of them is open.

- **Rows** are 44 px on a touch-only screen.
- **A long path** ends with an ellipsis inside its row; the results never scroll sideways.
- **The field** takes its band's full height.

## Files you OWN

- `apps/core/src/shared/components/CommandPalette.tsx` and its test.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- Start's search, which shares the sources but not the layout.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test: a result with a 200-character path keeps the list's scroll width equal to its width.
2. Build it.
3. Walk at 390x844 and 768x1024 by touch and 1280x800, searching for a deep file.

## Acceptance

- [ ] No sideways scroll in the results at any viewport, rows 44 px on a touch-only screen.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of the palette with a deep file
      found, read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-10, 1.568.0, ready for deploy)

A result's name and path are `truncate` lines, so a long path ends in an ellipsis inside its row; the path's full text
is the line's `title` for a mouse. A result row and the field carry `touch:min-h-target`, and the field's band now
stretches the field to its full height (the icon and the Esc key centre themselves). The two lines went from
`leading-none` to `leading-tight`, with the row's padding cut from `py-2` to `py-1.5` and the gap dropped, because the
ellipsis clips the line box: at a leading of 1 a "y" lost 1.5 px (measured, glyph descent 4 px against 2.5 px of box).
A desktop row is 41 px where it was 40. One side effect: an app's description also stays on one line now and ends in
an ellipsis on a phone, where before it wrapped and made the row taller.

The new `CommandPalette.test.tsx` (the path line truncates and carries the path as its title; every row and the field
carry the touch height; the band stretches the field) failed on the old palette, then passed. The new
`apps/core/e2e/palette.spec.ts` stubs the files search with a 200-character path that has no break in it (so it does
not write into the machine's real home) and checks the results' scroll width against their width on every project,
and rows and the field at 44 px or more on the phones; it failed on all four projects with the old palette, then
passed. Walked in a cloud session (backend and Vite on the host) with a real deep file: the results went from
943 px of scroll in 354 to none at 390x844, from 943 in 324 to none at 360x640, from 943 in 596 to none at 768x1024,
and from 866 in 596 to none at 1280x800; rows from 42 to 44 px on touch; the field from 20 px in a 36 px band to
44 px filling a 46 px band (its 2 px bottom border) on touch, and 31 px filling the band at 1280. A tap on the deep
file opens it and closes the palette. Checked in Apricot light, Apricot dark and Classic dark. Shots:
`/tmp/claude-0/s/062583162090/scratchpad/shots/148/before/` and `.../148/after/` (`palette__<viewport>__<look>.png`).
brief-board was not updated: it is not installed in this session. Owner step: `node cli.ts imbatranim-os server` from
vps-deploy.
