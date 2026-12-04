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
