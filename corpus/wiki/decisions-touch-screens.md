---
summary: On touch-only screens the desktop follows phone and tablet conventions (2026-12-11, the owner's answers to the phone and small-screen walk): one workspace button on a touch tablet, windows opened maximised with the restore button kept, and on a phone one toast at a time. The desktop layout is unchanged; a revisit of the 2026-11-13 phone taskbar approval for one point.
updated: 2026-12-11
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
[brief 166](../briefs/todo/166-the-touch-shell-one-toast-one-workspace-button-windows-maximised.md).

The owner's call 1 of the same walk, a windows button with a sheet where the task strip cannot hold one task, is
answered but not specified: since brief 155 no screen matches its trigger, so it waits for the owner.
