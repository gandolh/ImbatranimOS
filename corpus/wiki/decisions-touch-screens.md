---
summary: On touch-only screens the desktop follows phone and tablet conventions (2026-12-11, the owner's answers to the phone and small-screen walk): one workspace button on a touch tablet, windows opened maximised with the restore button kept, and on a phone one toast at a time. The desktop layout is unchanged; a revisit of the 2026-11-13 phone taskbar approval for one point. On a phone the windows button and sheet replace the task strip (owner, 2026-12-11 grill), and each sheet row opens the task menu from a ⋮ button or a long-press (owner, 2026-12-20).
updated: 2026-12-20
---

# Decisions: touch screens follow the touch platforms (2026-12-11)

## On touch-only screens the desktop follows phone and tablet conventions
_2026-12-11_ — This revisits the 2026-11-13 approval of the phone taskbar
([decisions-themes.md](decisions-themes.md)) for one point: the one workspace button was given to widths under 600 px
only. After the phone and small-screen walk ([research-phone-owner-calls.md](research-phone-owner-calls.md)) the
owner answered, for a touch-only screen (`(hover: none) and (pointer: coarse)`, whatever its width):

- **one workspace button** (the number over four dots, a menu) replaces the four pips, on a touch tablet as on a phone;
- **windows open maximised**, the restore button kept where it is today, as iPadOS and ChromeOS's tablet mode do;
- **on a phone, toasts show one at a time**, the rest going straight to the notification panel, as Android's
  heads-up notifications do.

The desktop layout is unchanged: the Win7-classic taskbar, Start button and menu, tray and desktop icons stay where
they are, and a mouse screen keeps four pips, floating windows and the toast stack at every width. The owner said on
2026-11-06 that the OS is "not stuck with win7 style"; the skeleton stays and, on a touch screen, the touch
platforms' own habits apply.

Rejected:
- four 44 px pips on a touch tablet (176 px of a 768 taskbar whose task strip already scrolls);
- floating windows on a touch tablet (a 768 tablet shows Calendar as a 720x560 box over the icons);
- keeping the stack of up to five toasts on a phone (four cover the lower half of a 390 screen).

**Why:** a touch tablet is used like a phone with more room, and the touch platforms the owner knows settled these
three habits long ago; a mouse screen does not have the problem. Built in
[brief 166](../briefs/done/166-the-touch-shell-one-toast-one-workspace-button-windows-maximised.md).

## On a phone the windows button replaces the task strip
_2026-12-11_ — The owner's call 1 of the same walk was a windows button with a sheet; its trigger came back to the
owner because since brief 155 a 360 px strip holds a task. The owner, in the grill of 2026-12-11: **always on a
phone**. On a phone (touch-only and under 600 px, as for the toasts) the taskbar shows no task strip: a button with the
open-window count opens the windows sheet, a list of the open windows to switch to or close, as Android's Recents and
iOS's app switcher do. A touch tablet keeps the strip, and a mouse screen is unchanged.

Rejected:
- the button only when the windows don't all fit (the bar would change shape as windows open);
- no sheet, today's scrolling strip (one 44 px task at a time on a 360 phone).

**Why:** the phone platforms the owner knows have no task strip, and a switcher that is always in the same place is
easier to learn than one that appears with the third window.

_2026-12-20_ — Each row of the windows sheet opens the task strip's menu two ways, the owner's call in the backlog
grill of 2026-12-20: a ⋮ button between the row and its close button, and a long-press on the row. Both open the same
`TaskbarContextMenu`, built by one hook the strip and the sheet share. Close, minimise and move keep the sheet open;
maximise, restore and a launcher action close it, as a tap on the row does. Rejected: the button alone, the long-press
alone. Built in [brief 177](../briefs/done/177-the-windows-sheet-opens-the-task-menu.md).
