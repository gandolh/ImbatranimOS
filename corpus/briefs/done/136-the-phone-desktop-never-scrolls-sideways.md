# Brief 136: The phone desktop never scrolls sideways, and a long label fits

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one layout function and a label's box.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S3 (rank 5 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

Part 1 of the walk, with a pinned icon and the Games folder on the desktop: at 390 and 360 the icon layer is 408
px wide and scrolls sideways, and notes.txt is cut at the right edge. The phone grid counts its rows as icons over
columns, so the cells a pinned icon (Terminal) covers push the last icon into a fifth column at x 328
(`apps/core/src/shared/components/desktop/layoutIcons.ts`). "Minesweeper" breaks mid-word at every width: 65.9 px of
text in a 64 px label box, 71.8 px at the coarse pointer's 14 px. Part 2's fresh home had no pinned icon and did not
overflow, which fits the cause.

Shots: part 1's `os129-walk/shots/desktop__390x844__apricot-dark.png`.

## Decisions

None of them is open.

- **Rows, never a column past the screen:** on a phone the grid takes as many columns as fit the width and adds rows
  below for everything else, pinned icons' cells included; the icon layer scrolls down, never across.
- **Labels:** a label may use the whole 80 px cell, so "Minesweeper" fits at 13 and at 14 px; a longer word still ends
  with an ellipsis, never a break inside it.

## Files you OWN

- `apps/core/src/shared/components/desktop/layoutIcons.ts`, `DesktopIcon.tsx` and their tests.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The desktop's 80 px column and 88 px phone stride (approved 2026-11-13).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test in `layoutIcons.test.ts` that fails today: with a pinned icon on a phone grid no cell lands past the
   width.
2. Fix the layout and the label box.
3. Walk at 390x844 and 360x640 with a pinned icon and a folder, and at 1280x800.

## Acceptance

- [ ] At 390 and 360 the icon layer's scroll width equals its width, and every icon is whole.
- [ ] "Minesweeper" shows on one line at 1280 and on a phone.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of the desktop with a pinned icon,
      read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-09)

Built in two code commits. `layoutIcons` now takes a phone grid's rows from the icons plus the cells pinned icons cover
(test "adds rows for the cells a pinned icon covers instead of a fifth column" failed first: 408 > 390). The label in
`DesktopIcon` is 80 px wide with 3 px padding, each word in its own `truncate` box. Brief 134's clip had already stopped
the page from scrolling sideways, so only the icon layer reproduced. The walk used 36 items (17 extra files) and Terminal
pinned, at 390x844, 360x640 and 1280x800, Apricot light and dark: icon layer 408 wide before, 390 and 360 after; no
mid-word break at any width. Shots: `os-briefs-2026-12-08/136/before-c/` (before) and `os-briefs-2026-12-08/136/after2/`
(after). The shell walk at 390x844 and 1280x800 (60 shots) is in `os-briefs-2026-12-08/136/resume-shell/`.
