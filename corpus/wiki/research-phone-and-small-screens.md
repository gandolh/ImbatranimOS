---
summary: Brief 129's walk of what still breaks on a phone, a tablet and a small laptop (2026-12-04). Part 1 walked the 14 shell surfaces at 390x844, 360x640, 768x1024, 1024x768, 1024x600 and 1280x720 in Apricot light and dark, with Classic dark at 390 and 1280. Sign-in and Start pass. The shortcuts overlay outgrows every screen, a laptop's too. The file dialog is 520 px wide on a phone. The phone desktop scrolls sideways (408 px). The notification panel's first open on touch lands off-screen. Touch tablets keep mouse-sized targets. The on-screen keyboard rule is `interactive-widget=resizes-content`, with the taskbar hidden while typing. The 17 apps are part 2's.
updated: 2026-12-04
---

# What breaks on a phone and on a small screen (brief 129)

The owner asked on 2026-12-02 for the layout to work on a phone and on small devices. This page is the walk that
answers it. It is built in two parts: part 1 (2026-12-04) walked the shell and wrote the keyboard rule; part 2 walks
the 17 built-in apps, ranks every fix and files the briefs. Nothing in the code changed.

## How it was walked

- **Where:** the reused dev container (`infrastructure-dev-1`) with brief 128's code (1.518.0), in Chromium 1254
  through Playwright 1.63, one batch at a time.
- **Viewports:** phones 390x844 and 360x640 (touch, an Android user agent, DPR 2.625); tablets 768x1024 and 1024x768
  (touch, no hover); laptops 1024x600 and 1280x720 (mouse). Every context reported what it claims: the four touch
  ones match `(hover: none) and (pointer: coarse)`, the laptops do not.
- **Looks:** Apricot light and Apricot dark everywhere; Classic dark at 390x844 and 1280x720. The mode followed the
  browser's colour scheme through the System preference; the owner's setting was put back after each batch.
- **Probes, per surface:** a sideways scroll on the page or inside the surface; a control cut off or past the screen
  with no scroller to bring it in; a target under 44 px on a touch viewport; text under 11 px, or 12 px on a coarse
  pointer (the house floor, [ui-conventions.md](ui-conventions.md) rule 12); a dialog or menu bigger than the screen
  with nothing that scrolls; a word wider than its box. Hover-only and keyboard-only actions were read from the code.
- **Loaded, not empty:** four notifications with long titles and two actions, six windows behind Alt+Tab, three
  widgets, two notes made through the API at laptop places (x 900 and x 160), the Games folder on the desktop. The walk
  deleted its notes afterwards; widgets and notifications live in the browser only.
- **Scripts and shots stay out of the repo,** in the brief run's scratch folder `os129-walk/`: `walk.mjs` takes a
  surface list and a viewport list (part 2 walks apps with `app:<id>`), `README.md` says how to run it, the probe JSON
  is in `out/`, and a shot is `shots/<surface>__<viewport>__<look>.png`. One surface at all six viewports in two
  looks takes 30 to 60 s.

## Findings: the shell

Viewports: P = both phones, T = both tablets, L = both laptops. Looks: every finding held in Apricot light, Apricot
dark and the Classic dark spot checks; no finding is one look's own.

| Surface | Verdict | What breaks, where | Shots (`os129-walk/shots/`) | Fix |
| --- | --- | --- | --- | --- |
| Sign-in | Passes | Nothing at any viewport: no overflow, the field and Sign in are 48 px on a phone, nothing under the floor. | `signin__390x844__apricot-dark.png` | none |
| Cover screen | Fails on touch (P, T) | Uncover is a 32 px default button where Sign in is a 48 px primary one; "Sign out instead" is a 16 px link. L passes. | `cover__390x844__apricot-dark.png`, `cover__390x844__classic-dark.png` | S10 |
| Desktop with folders | Fails (P); one label at every width | At 390 and 360 the icon layer is 408 px wide and scrolls sideways; notes.txt is cut at the right edge. The phone grid counts its rows as icons over columns, so the cells a pinned icon (Terminal) covers push the last icon into a fifth column at x 328 (`layoutIcons.ts`). "Minesweeper" breaks mid-word at every width: 65.9 px of text in a 64 px label box, 71.8 px at the coarse 14 px. Brief 127's walk saw XTerm and Games cut too; this walk saw only notes.txt cut. | `desktop__390x844__apricot-dark.png`, `desktop__1024x600__apricot-light.png` | S3 |
| Taskbar | Fails (P, T) | With four windows the task strip is 68 px wide at 390 and 42 at 360: one task whole, the next cut at the edge, the rest past a sideways scroll with no cue, and the current window's task out of view. At 768 the strip scrolls too (444 px in 166). On a touch tablet the buttons are 32 px and the workspace pips 24 px. L passes; at 1024x600 four tasks fit. | `taskbar__360x640__apricot-dark.png`, `taskbar__768x1024__apricot-light.png` | S6, S9, owner 1 and 3 |
| Start | Passes (P, L); small targets (T) | The phone sheet is as approved: nothing past the screen, the A-Z list reached by its scroll. On a touch tablet the search is 40 px, Clear recent 32, Cover screen and Log off 34. | `start__390x844__apricot-dark.png`, `start__1024x768__apricot-dark.png` | S6 |
| Command palette | Fails on touch (P, T) | Result rows are 42 px; a long file path runs past its row, so the results scroll sideways (377 px in 354 at 390); the field is 20 px tall in its band. L passes. | `palette__390x844__apricot-dark.png` | S11 |
| Notifications | Fails on touch (P, T) | The first open in a page lands off-screen: the panel's top at y 973 on an 844 screen, the page widened to 514 px at 390 and 874 at 768; the second open is placed right (walked in both orders). Remove on an item shows only on hover, so touch can only Clear all. Do Not Disturb, Mark all read and Clear all are 21 to 23 px. L passes. | `notifications__390x844__apricot-dark.png` (first open) | S4 |
| Toasts | Fails on touch (P, T) | The dismiss button is 20 px and the action buttons 21 px tall; four toasts cover the lower half of a 390 screen. L passes. | `toasts__390x844__apricot-dark.png` | S4, owner 2 |
| Shortcuts overlay | Fails everywhere, laptops too | The kit `Dialog` has no height cap, so the list is 1883 px tall at 390 and 1016 at 1280x720; its title and Close sit above the screen and nothing scrolls. It opens only with F1 or `?`, which is right for a list of keyboard shortcuts. | `shortcuts__390x844__apricot-dark.png`, `shortcuts__1280x720__apricot-dark.png` | S1 |
| File dialog (open, save) | Fails (P); small targets (T) | `FilePicker` is a fixed 520x340 box, centred on a 390 screen with both sides cut: Close, the places (Home, Notes, Recent) and Save are out of reach. On a touch tablet the places are 16 px, Up 16, the name field and Save 25. L passes. | `file-save__390x844__apricot-dark.png`, `file-open__360x640__apricot-dark.png` | S2 |
| Widgets | Fails at every width | Text at 9 and 10 px in all three widgets (Today, CPU, RAM, "collecting…", the clock's date). On a phone the three pile up 28 px apart, over each other and the icons. Remove shows only on hover; the desktop menu still turns a widget off, so touch has a way. | `widgets__390x844__apricot-dark.png` | S7 |
| Desktop menu | Passes (P, L); small targets (T) | A long press opens it and its rows are 44 px on a phone; on a touch tablet they are 27 px. | `widget-menu__390x844__apricot-dark.png` | S6 |
| Sticky Notes' notes | Fails below 1120 px | A note placed at x 900 on a laptop is drawn there at every width, so at 1024 and below its text and all three buttons are off-screen (1024x600 shows its left 124 px); only the Sticky Notes window can take it off the desktop. Rule 48 clamps a note only when it is dropped. The header buttons are 14 px on touch. | `sticky__360x640__apricot-dark.png`, `sticky__1024x600__apricot-dark.png` | S8 |
| Alt+Tab | Passes (L, 1024x768); strip scrolls (P, 768) | Keyboard only; on touch the taskbar switches windows. With six windows the strip scrolls sideways at 768 and below (772 px in 310 at 390, in 612 at 768). | `alttab__390x844__apricot-dark.png` | S12 |

## The shell fixes to file (part 2 files them with the apps' and ranks them all)

In the shell's own order of harm. Each follows today's shell and copies Android, iPadOS or GNOME's touch mode; none
changes the phone taskbar or the Start sheet approved on 2026-11-13.

1. **S1 The kit dialog fits the screen.** `Dialog`'s popup is capped at the screen's height less a margin and its body
   scrolls, the title band staying put; Close is 44 px on touch. Fixes the shortcuts overlay at every viewport and
   any long dialog in the kit apps (a kit change, so imbatranim-apps takes it with `kit:sync`).
2. **S2 The file dialog on a phone.** Under 600 px it fills the screen above the taskbar, as Android's picker does;
   the places become a wrapping row above the list (a list, not a side pane); rows, Up, the name field and Save are
   44 px on touch. Fixes the cut 520 px dialog at 390 and 360 and the 16 px targets on tablets.
3. **S3 The phone desktop grid.** On a phone the grid adds rows, never a column past the screen; a label may use the
   whole 80 px cell, so "Minesweeper" fits at both type sizes. Fixes the 408 px sideways scroll and the cut notes.txt.
4. **S4 Notifications on touch.** The panel opens on screen the first time (likely its lazy chunk, which only a
   hover preloads, arriving after the popover is placed; the build checks), fits the phone's width, and shows each
   item's Remove on touch; Do Not Disturb, Mark all read, Clear all and a toast's dismiss and actions are 44 px on
   touch. The walk saw the first-open miss on the Vite dev server, where lazy chunks load slowly; the build
   reproduces it on the built desktop first.
5. **S5 The on-screen keyboard rule** (below), with the owner's check on the Android phone in its acceptance.
6. **S6 Touch tablets take the touch sizes.** The 44 px floor follows `(hover: none) and (pointer: coarse)` as well
   as the width under 600 px: the taskbar's buttons, Start's search and foot, kit menu rows. Fixes 24 to 34 px
   targets at 768 and 1024. Whether the four pips fold into one button there is the owner's (below).
7. **S7 Widgets.** Their text at the house floor (11, 12 on a coarse pointer); a new widget goes to the first place
   that overlaps no other; Remove shows on touch. Fixes the 9 px text everywhere and the pile-up on a phone.
8. **S8 Notes on the desktop.** A note is drawn inside the desktop it is shown on, its stored place kept, as a pinned
   icon is (`clampToDesktop`); its header buttons are 44 px on touch. Fixes the unreachable note under 1120 px.
9. **S9 The task strip keeps the current task in view.** The current window's task scrolls into view when focus
   changes, and a fade marks the cut edge (the house `mask-image`, as Start's list has).
10. **S10 The cover screen.** Uncover is the 48 px primary button Sign in is; "Sign out instead" is a 44 px row on
    touch.
11. **S11 The palette on touch.** Result rows 44 px; a long path ends with an ellipsis inside its row; the field
    takes its band's height.
12. **S12 Alt+Tab wraps.** When its cells do not fit in one row, the switcher wraps them into rows, as Windows'
    does, instead of scrolling.

## The on-screen keyboard: the rule

**The viewport tag takes `interactive-widget=resizes-content`, and on a touch-only phone the taskbar hides while the
keyboard is up.** A maximised window then ends at the keyboard's top edge, as an Android app does with
`adjustResize`.

- **Today (`resizes-visual`, Chrome on Android's default since Chrome 108):** the keyboard shrinks only the visual
  viewport. `innerHeight` and `h-dvh` keep their size, so a maximised window stays as tall as the screen with its
  lower part under the keyboard. Chrome pans the page to the focused field, which pushes the title band off the top,
  and a window's own scroller never shrinks, so a Save or Send button low in it stays under the keyboard.
- **With `resizes-content`:** the layout viewport shrinks with the keyboard; `innerHeight` and `h-dvh` follow. The
  desktop already listens: `App.tsx` calls `reflowToViewport()` on `resize` (200 ms debounce), which fits every
  maximised window to `innerHeight - taskbarHeight()` (`windowStore.ts`). Dialogs, toasts and the Alt+Tab layer are
  fixed, so they centre in the smaller box. The Linux connection sends a `viewport` message on the same `resize`
  (`connection.ts`), so a Linux window lays out again each time the keyboard opens: the cost, and why the check below
  takes one.
- **The taskbar while typing:** 56 px of the roughly 400 px left above a keyboard is too much, and Android apps hide
  their bottom bars while it is up. Keyboard up means touch-only, an editable element focused, and `innerHeight` more
  than 150 px under the tallest seen at this width; `taskbarHeight()` answers 0 meanwhile. The bar returns when the
  field loses focus or the height comes back.
- **Support (MDN's compatibility data, read 2026-12-04):** Chrome on Android 108+, Samsung Internet 21+ and Firefox
  on Android 133+; Safari on iOS adds it in 27.3, in beta that day. Desktop browsers and today's iPhones ignore the
  key and keep today's behaviour, so nothing gets worse there.
- **The VirtualKeyboard API is not used.** It is experimental, Chromium-only (Chrome 94+, Samsung Internet 17+; no
  Safari, no Firefox) and needs HTTPS. Its one lever, `navigator.virtualKeyboard.overlaysContent = true`, makes the
  keyboard cover the page and leaves the layout to `keyboard-inset-*` and `geometrychange`: the opposite of resizing,
  and more code for one engine.
- **The owner's check, in the brief that builds it (the Android phone):** Notepad maximised, tap low in the text:
  the window ends above the keyboard with the caret in view and no taskbar; hide the keyboard: the taskbar is back.
  The same in Terminal and in the palette's field, and XTerm redraws once per open. Emulation shows no keyboard, so
  only the phone can pass this. The Linux apps' own keyboard gap is the todo
  [linux-apps-take-the-phones-keyboard](../todos/linux-apps-take-the-phones-keyboard.md).

Sources: Chrome for Developers, "Prepare for viewport resize behavior changes coming to Chrome on Android" (Chrome
108); MDN, "VirtualKeyboard API" and the `<meta name="viewport">` reference, with their compatibility tables.

## For the owner

Taste calls the walk cannot make; none blocks a fix above.

1. **The phone taskbar with more windows than fit.** At 360 with four windows one task shows. (a) Keep the strip as
   approved, with S9's current task in view and a fade at the cut. (b) A windows button with the count that opens a
   sheet of open windows, as Android's Recents does, in the strip's place on a phone. (c) Move Volume off the phone
   taskbar (into Settings or the clock's menu) to free 48 px, one more task. The walk would pick (a) now and (b) if
   (a) still feels cramped on the phone.
2. **Toasts on a phone.** Four stacked toasts cover half the screen. (a) Keep the stack (today). (b) One at a time,
   as Android's heads-up notifications are, the rest going straight to the panel.
3. **The workspace pips on a touch tablet.** At 44 px each, four pips take 176 px of a 768 taskbar whose task strip
   already scrolls. (a) Four 44 px pips. (b) The phone's one workspace button (the number over four dots, a menu),
   which the 2026-11-13 approval gave widths under 600 px only. The walk would pick (b).

## Apps: part 2

Part 2 of brief 129 fills this section: the 17 built-in apps' main screens and most-used dialogs at the same
viewports, then one ranked list of every brief filed, the shell's included.
