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

## Outcome (2026-12-20)

Done in `44d5b62` (1.662.0), ready for deploy. `brief-board` isn't installed in the cloud session this was built in,
so the board wasn't updated.

- **One hook builds the menu.** `useTaskMenu()` in `taskMenu.ts` returns the `TaskbarContextMenu` props for a window
  and a `done(outcome)` callback: `"forward"` for maximise, restore and a launcher action, `"stays"` for move,
  minimise and close, `"dismissed"` when the menu closes on its own. `Taskbar.tsx` uses it with no change in
  behaviour; its tests pass unchanged. `TaskbarContextMenu.tsx` is unchanged.
- **The sheet's two ways in.** Each row gets a ⋮ button between the row and Close (44 by 44, "More for <title>",
  `aria-haspopup="menu"`, `aria-expanded`), which opens the menu at its bottom-left corner, and a long-press, which
  opens it at the finger and cancels the row's click. The long-press is the kit's `useLongPress` on the list, finding
  the row by `data-window-press`.
- **What closes the sheet.** `"forward"` closes it; `"stays"` closes it only when the window is being closed and the
  sheet would otherwise lose it under the close animation (`pendingCloses`).
- **Found while testing:** moving a window from the menu also switches the desktop to that workspace (the store's
  `moveWindowToWorkspace`), so the sheet then lists that workspace's windows. The test asserts that.
- **Outside the brief's list:** `WindowsButton.test.tsx` waited a fixed five ticks for the lazy sheet, which became
  too few once the sheet imported the menu; it now polls with `vi.waitFor`. No assertion changed.

Tests: `WindowsSheet.test.tsx` has 4 new (the ⋮ button opens the menu; a long-press opens it and the lift doesn't
focus the window; close and move keep the sheet open and the list follows; maximise closes the sheet). The taskbar
folder's 69 pass.

**Browser check:** there was no dev container, so Vite's dev server ran with `VITE_API_URL=/api` and Playwright
answered `/api` with mock values: a signed-in owner, the look under test in the prefs, no old data, and empty lists for
everything else. Pixel 7 (412 by 839, touch) and 360 by 800, Apricot light and Classic dark, with Calculator, Clock
and Calendar open:

- every row's title shows in full (rows 284 px wide at 412, 232 px at 360; nothing cut);
- the menu opened from the last row's ⋮ sits inside the screen at both widths (it opens upwards, 249 px tall);
- it lists the window's name, Move to workspace 1-4, Restore, Minimise and Close;
- a touch held for 700 ms on a row opens it, and the sheet stays open.

The screenshots (`apricot-light-sheet.png`, `apricot-light-menu.png`, `classic-dark-sheet.png`,
`classic-dark-menu.png`, the long-press shots and the `360-` set) were read and kept in the session's scratch folder,
not in git. A Linux app's launcher actions weren't seen: the mock had no Linux apps.

**Checks run:** the taskbar tests while working; `npm run check` once at the end (exit 0, 3607 tests; brief 176's
outcome has the `tar` note); `bash corpus/lint.sh` (exit 0).

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os server` (the web build ships in the image),
together with brief 176.
