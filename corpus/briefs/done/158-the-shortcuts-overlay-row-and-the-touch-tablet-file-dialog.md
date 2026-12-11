# Brief 158: The shortcuts overlay's first row fits a phone, and the file dialog grows on a touch tablet

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: two narrow layout fixes, each with an e2e.

Filed 2026-12-11 from two items of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md).

## Context

1. **The shortcuts overlay's first row squeezes on a phone.** `ShortcutList` (`ShortcutsOverlay.tsx`) lays each row out as
   `flex items-baseline justify-between`, the description block `min-w-0` and the key badges `shrink-0`. At 390 px the
   three badges of "Open the power menu" (`Ctrl + Alt + End` or `Ctrl + Alt + Delete`) take nearly the whole row, so the
   description wraps to one word per line and the badges run past the box. Measured again on 1.580 (390x844, Apricot dark).
2. **The file dialog on a touch tablet shows about four rows.** `FilePicker.tsx` fixes the window layout at `h-[340px]
   w-[520px]`; with 44 px rows on touch screens that is four rows and a scroller, in a 768x1024 viewport with room to
   spare. The picker already reads the touch-only query (`useMedia(TOUCH_ONLY)`, `shared/lib/touchOnly.ts`) and marks
   itself `data-touch`.

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- 1: a row whose key badges don't fit beside its description puts them on their own line under the description,
  left-aligned, at any width (a wrapping row, not a phone-only breakpoint). Rows that fit stay as today. No description
  wraps to one word per line, no badge runs past the box, the badges keep their size. A row's note does not count
  toward whether the badges fit (it wraps inside the description as today), so desktop rows with a long note stay as
  they are.
- 2: on touch-only screens the dialog's list grows with the viewport: the picker takes up to 60% of the viewport
  height, never less than today's 340 px. Mouse and desktop sizes stay exactly as today; the phone-width layout, which
  already differs, stays as it is. The query is `TOUCH_ONLY` through core's `useMedia`, which the picker already uses
  (no new copy).
- Each fix gets a test that fails on today's code. Only a browser shows layout, so both are e2e specs in
  `apps/core/e2e/` (jsdom has no layout; a class-name unit test would only pin the implementation).

## Steps

1. Overlay: write `e2e/shortcuts.spec.ts` (phone-390: the first row's description is not squeezed and the badges sit
   under it inside the box; desktop-1280: that row keeps its badges beside the description). See it fail. Make the row
   `flex-wrap`, the description block `flex-auto` (its note `w-0 min-w-full`), the badges `shrink-0`. Walk 390x844
   Apricot dark, before and after.
2. Dialog: write `e2e/filePicker.spec.ts` (768x1024 touch: the list box is taller than 340 px and at most 60% of the
   viewport; 1280x800 mouse: exactly 340 px). See it fail. Make the picker's window height `max(340px, 60dvh)` when
   `touch` and not `phone`. Walk 768x1024 touch before and after, and one 1280x800 after shot.

## Files you OWN

- `apps/core/src/shared/components/shortcuts/ShortcutsOverlay.tsx`,
  `apps/core/src/shared/components/files/FilePicker.tsx`.
- `apps/core/e2e/shortcuts.spec.ts`, `apps/core/e2e/filePicker.spec.ts`.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [ ] At 390x844 the first row's description reads on lines of several words and its badges sit under it, left-aligned,
      inside the box.
- [ ] At 1280x800 the same row is unchanged (badges to the right of the description).
- [ ] At 768x1024 touch the dialog's list is taller than 340 px, at most 60% of the viewport; at 1280x800 with a mouse
      it is 340 px.
- [ ] Each new e2e fails before its change and passes after.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- imbatranim-apps must be pushed to afd1bcc first (main pins it), the `kit:sync` from brief 157 (d14d7f5e) done if not
  yet, then `node cli.ts imbatranim-os server` from vps-deploy. This brief changes no kit code.

## Outcome (2026-12-11, 1.582.0, ready for deploy)

Overlay: each row is a wrapping flex row, the description block `flex-auto` with its note at `w-0 min-w-full` (so the
note doesn't decide whether the badges fit), the badges `max-w-full shrink-0`, so they drop under the description,
left-aligned, when they don't fit and wrap among themselves when even they are wider than the box. Dialog: on touch
without the phone layout the box is `h-[max(340px,60dvh)]` (core's `useMedia(TOUCH_ONLY)`, already in the picker; no new
copy). Both e2e specs failed on the old code (badge right edge 431 px in a 343 px box; picker 340 px at 768x1024) and
pass now; the 1280x800 mouse case measures 340 px. Walks in the dev container: 390x844 Apricot dark shows "Open the
power menu" on one line with its badges under the description, inside the box; 768x1024 touch shows ten rows before
the scroller where there were four (box 614 px tall); the desktop dialog after shot is unchanged (the walk has 1280x720,
not 1280x800; the e2e covers 1280x800). I looked at all three. Shots: `os-briefs-2026-12-08/overlay-dialog/before/`,
`.../after/`. Owner steps: push imbatranim-apps to afd1bcc; `kit:sync` to d14d7f5e (brief 157) if not done; then
`node cli.ts imbatranim-os server` from vps-deploy. No kit code changed here.
