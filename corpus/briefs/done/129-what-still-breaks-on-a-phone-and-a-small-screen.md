# Brief 129: What still breaks on a phone and on a small screen is walked, written down and filed as briefs

**Depends on:** briefs 125 to 128 (the walk covers the new desktop).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: research across the shell and the 17 built-in apps, ending in build briefs.

Filed 2026-12-02. Research only: nothing in the code changes. The brief ends by writing the build briefs it
recommends.

## Context

The owner, 2026-12-02: "For imbatranimOS could you take a look on responsiveness of the layout so that it can be used
on mobile or small devices too?"

What is built and live:

- **The shell's own phone layout.** Brief 21 fitted Settings. Brief 88 made windows open maximised under 600 px, the
  taskbar 56 px, Start a sheet and the desktop grid scroll. Briefs 91 and 96 handled motion, 44 px menu rows and menus
  that scroll.
- **Touch and the visible height.** Brief 125 adds tap to open, long press for menus and the dynamic viewport height.

What nothing has adapted, by a count of `phone:` and breakpoint classes on 2026-12-02. A count proves nothing broken,
so these are suspects for the walk:

- **14 of the 15 add-ons have no phone or breakpoint class at all;** Image Viewer has two.
- **Their minimum sizes are wider than a phone.** Calendar 520 px, Code Editor 560, Diff 640, Logs 560, Paint 640,
  File Manager 480, Browser 420, System Monitor 420, Notepad 400, Terminal 400. A maximised window on a 390 px screen is
  narrower than that.
- **Shell parts with no phone handling:** the command palette, the shortcuts overlay, the notification panel, the file
  dialog (`FilePicker.tsx`), the widgets, Alt+Tab and Sticky Notes' notes on the desktop.
- **The middle widths.** From 600 to 1279 px, windows open at their default size, clamped, and only the kit apps fill
  the desktop. That covers a tablet in portrait at 768 px, a tablet in landscape at 1024 and small laptops at 1024x600
  and 1280x720.
- **The on-screen keyboard.** Android Chrome resizes only the visual viewport by default, so a field low in a maximised
  window may end up under the keyboard. The `interactive-widget` viewport key changes that. The todo
  [linux-apps-take-the-phones-keyboard](../../todos/linux-apps-take-the-phones-keyboard.md) is the Linux apps' side,
  already promoted.

## Decisions

All settled. None of them is open.

- **Viewports, in the reused dev container with Chromium's device emulation:**
  - phones: 390x844 and 360x640, with touch, an Android user agent and DPR 2.625;
  - tablets: 768x1024 and 1024x768, with touch and no hover;
  - small laptops: 1024x600 and 1280x720, with a mouse.

  Every surface is walked in Apricot light and Apricot dark, with Classic dark spot checks.
- **What gets walked:**
  - every shell surface: sign-in and the cover screen, the desktop with folders, the taskbar, Start, the palette,
    notifications, toasts, the shortcuts overlay, the file dialog, widgets, Sticky Notes' notes and Alt+Tab;
  - every built-in app's main screen and its most-used dialog, opened as the shell opens it at that width: Browser,
    Calculator, Calendar, Clock, Code Editor, Diff, File Manager, Image Viewer, Logs, Media Player, Notepad, Paint,
    Settings, Snipping Tool, Sticky Notes, System Monitor and Terminal.
- **What counts as broken:**
  - a sideways scroll on the page or inside a window;
  - a control cut off or out of reach;
  - a target under 44 px on a touch-only device;
  - an action reachable only by hover, double-click, right-click or a shortcut, with no touch path;
  - text under the house type scale's smallest step;
  - a dialog taller than the screen with no scroll;
  - a window whose minimum size forces content off the screen.

  Each finding records the surface, the viewport, the look, a shot path and what fixes it.
- **The on-screen keyboard is decided on paper, then checked by the owner.** Read Chrome's `interactive-widget` article
  and the VirtualKeyboard API's status, and recommend one rule. The two candidates:
  - `resizes-content`, which shrinks the maximised window above the keyboard (Android's adjustResize), plus what the
    taskbar does while the keyboard is up;
  - today's default.

  The brief that builds it carries the owner's check on the Android phone in its acceptance. Emulation shows no
  keyboard.
- **Each fix follows today's shell and the rulings already made.** Windows open maximised under 600 px, and the phone
  taskbar and Start sheet stay as approved on 2026-11-13. Fixes copy how Android, iPadOS and GNOME's touch mode handle
  the same thing: a list instead of a side pane, a bottom sheet instead of a popover, a toolbar that wraps or folds into
  a "more" menu. Today's cards and surfaces stay.
- **The output page is `corpus/wiki/research-phone-and-small-screens.md`,** under 200 body lines. It holds:
  - a table of findings per surface;
  - the keyboard recommendation;
  - the build briefs filed, ranked.
- **The follow-up briefs:**
  - one per app or per group of small fixes on one screen, as the house splits work;
  - written into `briefs/todo/` with the next free numbers, each with "None of them is open";
  - each with before and after shots at 1280x800 light and 390x844 dark;
  - each with `node cli.ts imbatranim-os server` as its owner step;
  - each with its board ticket.

  A fix that needs a taste call the owner hasn't made (the shape of a screen, one of two looks) goes into the page's
  "For the owner" list instead of a brief.
- **Shots stay out of the repo.** They go in a scratch folder outside it, and the page names their paths.

## Files you OWN

- `corpus/wiki/research-phone-and-small-screens.md` (new), the new briefs in `corpus/briefs/todo/`,
  [status.md](../../wiki/status.md), [log.md](../../log.md)

## Files you must NOT touch

- Any code. Any file outside `corpus/`.

## Steps

1. Read [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [ui-conventions.md](../../wiki/ui-conventions.md),
   brief 88's outcome and the 2026-11-13 rulings in `design/estate-redesign/` (the board notes and the controller's
   critique for imbatranimOS).
2. Walk the shell, then each app, at the viewports above. Take a shot per finding and read it.
3. Read on the keyboard: Chrome's `interactive-widget` docs and the VirtualKeyboard API. Write the rule.
4. Write the page, then the follow-up briefs, then their tickets (`brief-board create`, tags `fix` and `web`).

## Acceptance

- [ ] The page lists every surface and app walked, at which viewports, with a verdict and shot paths. Where it passes,
      it says so.
- [ ] Every finding the page calls a fix has a brief in `briefs/todo/` and a ticket. Every taste call is in the page's
      list for the owner, with the options.
- [ ] The keyboard rule is written, with the owner's Android check placed in the brief that builds it.
- [ ] `bash corpus/lint.sh` passes.

## Owner steps

- None for this brief. The follow-up briefs name theirs.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The viewports, the bar and the split into briefs are the controller's calls.

## Outcome (2026-12-04)

Done as research; no code changed. Part 1 walked the shell (`3c97952`), part 2 the 17 built-in apps the same day,
both at the six viewports in Apricot light and dark, with Classic dark at 390, 1024 and 1280x720. The page is
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md): every surface and app with its
verdict and shots, the fixes S1-S12 and A1-A6, briefs 132-149 in rank order, and six calls for the owner (a windows
sheet on the phone, one toast at a time, the four pips on a phone, windows on a touch tablet, the Code Editor on a
phone, Calendar's first view). The keyboard rule moved to its own page,
[research-phone-keyboard.md](../../wiki/research-phone-keyboard.md), and brief 137 carries the owner's Android check.

What the walk found that the suspects list did not predict: the notification panel's first open on a touch screen
lands off the screen because Chrome widens the layout viewport to fit the misplaced panel (390x844 read 636x1377); a
mouse at 390 places it right. The kit dialog's missing height cap breaks the shortcuts overlay on laptops too. Small
laptops otherwise pass.

**Tickets:** none. The board was not reachable from this session (no address or token), so no board call was made.
The owner's next `brief-board sync` files briefs 132-149 in To Do; or each with
`brief-board create <n> --title "<the brief's title>" --summary "<two lines>" --tag fix --tag web`.

**Commits:** `3c97952` (part 1) and this commit (part 2, the briefs, status and log).
**Checks run:** `bash corpus/lint.sh` (OK), `bash corpus/lint.sh --index`.
**Checks skipped:** `npm run check`: nothing outside `corpus/` changed.
**Owner steps:** none for this brief; the follow-up briefs name theirs.
