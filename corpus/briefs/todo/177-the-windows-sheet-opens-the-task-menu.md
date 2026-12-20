# Brief 177: The windows sheet opens the task menu

**Depends on:** nothing.

**Builder:** Sonnet: one button and one long-press per row, both opening the menu the task strip already has.

**Before you start:** run `brief-board guide`, then read [ui-conventions.md](../../wiki/ui-conventions.md).

Filed 2026-12-20 from the todo [the-task-menu-has-no-way-in-on-a-phone](../../todos/the-task-menu-has-no-way-in-on-a-phone.md),
found by the builder of [brief 168](../done/168-the-windows-sheet-on-a-phone.md).

## Context

Since brief 168 a phone shows a windows button and the windows sheet
(`apps/core/src/shared/components/taskbar/WindowsSheet.tsx`) in place of the task strip. Each row is a button (icon,
title, "minimised" or progress words) that focuses the window, then a 44 px close button. A tablet and a desktop keep
the strip, whose long-press (`useLongPress` from `@imbatranim/ui`, in `Taskbar.tsx`) opens `TaskbarContextMenu`:
move to another workspace, maximise or restore, minimise, close, and a Linux app's own launcher actions
(`linuxLauncherActions`). On a phone that menu has no way in now.

## Decisions

All settled. None is open.

- **Both ways in, the owner's call on 2026-12-20:** a ⋮ button on each row, between the row and its close button,
  and a long-press on the row. Both open the same menu. Rejected: the button alone, the long-press alone.
- **The same menu, not a copy.** The sheet opens `TaskbarContextMenu` with the props the strip passes. Move the
  props-building out of `Taskbar.tsx` into one place both callers use, so the strip and the sheet can't drift.
- **The ⋮ button is 44 by 44 px**, like the close button beside it, with `aria-label` "More for <title>" and the
  kit's menu-trigger semantics (`aria-haspopup="menu"`, `aria-expanded`). The glyph is ⋮ in the same text style as
  the close button's ×, not a new icon.
- **The menu opens at the ⋮ button** for a tap, and **at the finger** for a long-press, as the strip's does.
- **The sheet stays open under the menu.** Choosing an action that removes the row (close, move to another
  workspace) updates the list; choosing maximise or a launcher action closes the sheet, as a tap on the row does.
- **A long-press doesn't also focus the window.** The row's click is cancelled when the long-press fired, as on the
  strip.

## What to do

1. Pull the menu's props out of `Taskbar.tsx` into a hook or helper in the taskbar folder; the strip uses it with no
   change in behaviour (its tests pass unchanged).
2. The ⋮ button and the long-press in `WindowsSheet.tsx`, opening the menu from that helper.
3. Tests in `WindowsSheet.test.tsx`: the ⋮ button opens the menu with the window's title and actions; a long-press on
   a row opens it and doesn't focus the window; close and move from the menu update the list; maximise closes the
   sheet.
4. Check in a browser at a phone size with touch (Pixel 7 in Playwright or the dev container's page), in Apricot
   light and Classic dark: the row's title still has room (no truncation of a short title), and the menu stays on
   screen when opened from the last row.
5. `npm run check` once at the end.

## Files you OWN

- `apps/core/src/shared/components/taskbar/WindowsSheet.tsx`, `Taskbar.tsx`, `TaskbarContextMenu.tsx` (props only if
  the helper needs it), their tests, and the new helper beside them
- `corpus/wiki/decisions-touch-screens.md` (the windows sheet's line names the menu's two ways in),
  `corpus/wiki/status.md`, `corpus/log.md`

## Files you must NOT touch

- `packages/ui` (the kit's `useLongPress` and `ContextMenu` are used as they are)
- The strip's behaviour on a tablet and a desktop

## Acceptance

- The new sheet tests pass, and the strip's tests pass unchanged.
- `npm run check` exits 0.
- Screenshots at a phone size in Apricot light and Classic dark: the sheet with the ⋮ buttons, and the menu open from
  a row (kept out of git; the outcome names the paths).
- `bash corpus/lint.sh` is clean.
- The outcome names the owner step: `node cli.ts imbatranim-os server` from vps-deploy (the web build ships in the
  image).
