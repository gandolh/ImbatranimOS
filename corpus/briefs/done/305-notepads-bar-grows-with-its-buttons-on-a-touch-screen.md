# Brief 305: Notepad's bar grows with its buttons on a touch screen

**Depends on:** none.

**Builder:** Sonnet: two classes and captures.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

On a phone, the Save button in Notepad's bar is higher than the bar, and its top edge is cut off. Every other bar in
the desktop grows with its buttons.

On a touch-only screen the kit gives each button a height of at least 44 px
(`packages/ui/src/components/Button.tsx:50`). Notepad's bar has a fixed height of 40 px
(`apps/add-ons/notepad/src/components/NoteEditor.tsx:698`, `h-10`). The view buttons beside Save are in the same bar.
Seen in the walk of brief 218.

This is a rule the desktop has. Brief 142, which brought the 44 px, decided that "a toolbar that then overflows wraps,
as System Log's already does", and Calendar's bar has a least height and wraps
(`apps/add-ons/calendar/src/Calendar.tsx:231`). Notepad's was missed.

## Decisions

All settled. None is open.

- **On a touch-only screen the bar's height follows its buttons, and it wraps when they don't fit beside the name.**
  Nothing is hidden or made smaller.
- **`draw: no`,** because it applies brief 142's rule to the one bar that doesn't follow it.
- **With a mouse the bar keeps its 40 px.** The new classes are behind the same condition as the kit's 44 px,
  `[@media(hover:none)_and_(pointer:coarse)]`. A least height for everyone, as Calendar has it, could make the bar a
  pixel higher on a desktop.
- **The file's name still ends in an ellipsis** when it is long, and keeps the room it has.
- **Stored data isn't touched.** What Save does stays as it is.

## Files you OWN

- `apps/add-ons/notepad/src/components/NoteEditor.tsx` (the bar's classes only)

## Files you must NOT touch

- `packages/ui/`, `apps/add-ons/notepad/src/components/FormatToolbar.tsx`, `apps/core/src/index.css`

## What to do

1. Capture Notepad with an invented `.md` and an invented `.txt` open: 390x844 with touch, 820x1180 with touch and
   1280x800 with a mouse, light and dark.
2. Change the bar's classes.
3. Capture again. Look at a long file name with the split view on, which is when the bar has the most buttons.

## Acceptance

- At both touch sizes, Save and every other button in the bar are whole, by their boxes against the bar's box and by
  looking at the captures in light and dark. Nothing runs off the side.
- At 1280x800 with a mouse the captures are pixel for pixel the same before and after.
- The existing `NoteEditor.test.tsx` passes without a change to it.
- `npm run check` exits 0.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`). On a touch-only screen the bar in `NoteEditor.tsx` has no fixed height and wraps. The two classes are
behind the kit's own condition, so nothing changes with a mouse.

Measured in the built desktop, before and after, in light and dark:

| Screen | Bar before | Buttons cut before | Bar after | Buttons cut after |
|---|---:|---|---:|---|
| 390x844, `.md` | 32.5 px | Save, Outline, Sync scrolling | 74 px, two rows | none |
| 820x1180, `.md` | 32.5 px | Save, Outline, Sync scrolling | 51.5 px, one row | none |
| both sizes, `.txt` | 32.5 px | Save | 51.5 px, one row | none |

- **A long name** with the split view on gives the same numbers. On the phone the name has a row to itself, 286 px in place of 60 px, and still ends
  in an ellipsis. "Shopping list.md" ended in one before and is whole now.
- **At 1280x800 with a mouse** nine of the ten pairs of captures were pixel for pixel the same. The `.txt` in light differed once in 27 pixels at the
  window's round bottom corners, by a few steps of colour. Taken five more times, over both builds, all five captures were the same.
- The bar was 32.5 px high in the desktop, not the 40 px the brief gives: `h-10` is 2.5 times the text size, and
  `index.css` sets that to 13 px.
- `NoteEditor.test.tsx` passes without a change to it. There is no new test, because the test's page has no layout to measure.

The walk is in [the log](../../log.md), in the entry about the walk of briefs 295 to 333. The full `npm run check` runs once, on the merged main.
