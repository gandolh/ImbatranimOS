# Brief 168: On a phone, a windows button and the windows sheet replace the task strip

**Depends on:** brief 162 (`useTouchOnly()` in the kit), brief 166 (the touch shell), brief 134 (the notification
sheet, the pattern to copy).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one taskbar button and one sheet built from the kit's `BottomSheet`, with unit and e2e checks.

Filed 2026-12-12 from the owner's answer of 2026-12-11, recorded in
[decisions-touch-screens.md](../../wiki/decisions-touch-screens.md) ("On a phone the windows button replaces the task
strip") and the glossary's **Windows sheet** ([glossary-desktop.md](../../wiki/glossary-desktop.md)). It closes the
task-strip item of [small-screen-leftovers-from-briefs-143-153.md](../../todos/small-screen-leftovers-from-briefs-143-153.md).

## Context

On a phone the task strip in `Taskbar.tsx` (`useTaskStrip`, the `data-task-strip` row) scrolls sideways and shows
about one 44 px task at a time. Brief 145 kept the focused task in view; brief 155 gave it a few more pixels. The owner
chose the way Android's Recents and iOS's app switcher work instead: a button that shows how many windows are open and
opens a list of them.

What the shell has: the `touch:` variant (`(hover: none) and (pointer: coarse)`) and the `phone:` variant (`width <
600px`) in `apps/core/src/index.css`; `useTouchOnly()` in the kit and `isPhoneWidth` in `lib/phone.ts`; the kit's
`BottomSheet`, which `NotificationSheet.tsx` already uses on a phone; the task buttons' label, progress and attention
markers in `Taskbar.tsx`.

## Decisions

All settled, none open.

- **A phone is touch-only and under 600 px**, both at once (the owner's words, 2026-12-11). A touch tablet keeps the
  strip, and a narrow mouse window keeps the strip too. In CSS that is the two variants stacked; in code
  `useTouchOnly() && isPhoneWidth(width)`.
- **The button sits where the strip was**, after Search, always there on a phone, with the number of open windows
  (minimised ones counted). A window asking for attention puts the strip's attention marker on the button. With no
  windows it shows 0 and opens the sheet anyway, which says so: a control that is always in the same place is the
  point of the owner's choice.
- **The windows sheet** lists the open windows, the most recently focused first, each row with its icon, title, a
  minimised or progress marker as its task button has, and a close button (44 px). A tap on a row focuses that window
  (restoring it if minimised) and closes the sheet. Close goes through the window's own close path, so a window that
  asks before closing still asks. Escape and a tap outside close the sheet, as the notification sheet does.

## Steps

1. Tests first, see them fail: a unit test for the button (the count, the attention marker, hidden off a phone), and
   one for the sheet (rows in focus order, a tap focuses and restores, close calls the window's close path, the empty
   state).
2. The button and the sheet in `apps/core/src/shared/components/taskbar/`, the strip hidden on a phone.
3. E2E in `apps/core/e2e/` at a 390x844 touch context: no strip, the button reads 3 after three apps open, the sheet
   switches to the first one and closes another, the button then reads 2. At a 768x1024 touch context and a 390x844
   mouse context the strip is there and the button is not.
4. The leftovers todo: mark the task-strip item promoted to this brief.
5. `corpus/wiki/status.md` and `log.md`.

## Files you OWN

- `apps/core/src/shared/components/taskbar/Taskbar.tsx`, a new `WindowsButton.tsx` and `WindowsSheet.tsx` beside it,
  their tests
- `apps/core/e2e/` (a new spec, or `taskbarWidth.spec.ts`)
- `corpus/todos/small-screen-leftovers-from-briefs-143-153.md` (the one item), `corpus/wiki/status.md`,
  `corpus/log.md`

## Files you must NOT touch

- `packages/ui/` (use `BottomSheet` as it is), the window store's rules, the notification sheet

## Acceptance

- The repo's checks pass, the new unit tests and the e2e spec included, in the dev container.
- Screenshots at 390x844 touch, light and dark: the taskbar with the button, the open sheet with three windows.
- At 768x1024 touch and 1280x800 mouse the taskbar is unchanged.

## Owner steps

- Deploy imbatranim-os, then on the Android phone open three apps, switch between them from the sheet and close one.

## Outcome (2026-12-15)

Built in 437216ee and 7ce674c4 (1.645.0, 1.646.0); ready for deploy with `node cli.ts imbatranim-os server`, together with 172, 174 and 175.

- `WindowsButton.tsx` (the count, the attention marker, the layer the sheet rises in) and `WindowsSheet.tsx` beside `Taskbar.tsx`; `taskWords.ts` holds the progress words the task button's label and the sheet's rows share. `Taskbar.tsx` swaps the strip for the button when `useTouchOnly()` and the `PHONE` media query both hold.
- The count and the list cover the active workspace, as the strip did. A row shows "minimised" and the progress in words, not the bar.
- A window that asks before it closes (Terminal with a command running) puts its question in the window, under the sheet's backdrop; closing it from the sheet now closes the sheet (`pendingCloses`), so the question can be answered. Seen in a 390x844 touch walk, visible and minimised, before and after.
- Tests: core 975 to 986 (button 3, sheet 6, taskbar gating 2), 3548 to 3559 in all; `e2e/windowsSheet.spec.ts` (390 touch: no strip, 3 then switch then close then 2; 768 touch and 390 mouse: strip, no button). `taskbarWidth.spec.ts` now measures the windows button instead of a task button.
- Dev container gate: exit 0; host `npm run lint` exit 0 (the container still has minimatch 10). Screenshots at 390x844 light and dark, 768x1024 and 1280x800 were read and kept in the run's scratch folder, not in git.
- Gone on a phone: the task long-press menu (move to workspace, maximise); the Windows sheet has no menu yet.
