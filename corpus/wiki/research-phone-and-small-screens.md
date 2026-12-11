---
summary: Brief 129's walk of what still breaks on a phone, a tablet and a small laptop (2026-12-04). Part 1 walked the 14 shell surfaces at 390x844, 360x640, 768x1024, 1024x768, 1024x600 and 1280x720 in Apricot light and dark, with Classic dark at 390 and 1280. Sign-in and Start pass. The shortcuts overlay outgrows every screen, a laptop's too. The file dialog is 520 px wide on a phone. The phone desktop scrolls sideways (408 px). The notification panel's first open on touch lands off-screen. Touch tablets keep mouse-sized targets. The on-screen keyboard rule is `interactive-widget=resizes-content`, with the taskbar hidden while typing. Part 2 walked the 17 apps: Files and Paint break on a phone, the Terminal has no Ctrl or Esc on a phone's keyboard, Calculator's keys stay 32 px under an empty display, and every app's kit buttons are 20 to 28 px on touch. Eighteen briefs filed (132-149), ranked; six calls for the owner.
updated: 2026-12-04
---

# What breaks on a phone and on a small screen (brief 129)

The owner asked on 2026-12-02 for the layout to work on a phone and on small devices. This page is the walk that
answers it. It is built in two parts: part 1 (2026-12-04) walked the shell and wrote the keyboard rule; part 2 (the
same day) walked the 17 built-in apps, ranked every fix and filed the briefs. Nothing in the code changed.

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
- **Part 2** ran in a cloud session with no Docker daemon: the backend and Vite under `turbo dev` on the host (brief
  128's code, 1.519.0), a fresh owner, a home seeded with a few files. Same viewports, looks and probes, plus one: a
  control on screen whose centre another layer takes (the taskbar, a scrim). Each app is opened from Start's search,
  then its most-used dialog or second screen. It walked the shell again as a cross-check and agreed with part 1.
  Scripts in the session's scratch folder `/tmp/claude-0/s/579182637829/scratchpad/walk/` (`walk.cjs <viewport>
  <look>`, `summarise.cjs`); a shot is `../shots/<viewport>-<look>/<surface>.png`, beside that run's `results.json`.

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
   reproduces it on the built desktop first. Part 2 measured the mechanism: on a touch viewport the misplaced panel
   overflows, Chrome widens the layout viewport to fit it (390x844 read 636x1377), and the placement follows the wider
   box; a mouse at 390 placed the same panel at (5, 683). No popup may widen the page on touch.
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

## The on-screen keyboard

The rule (S5) is on its own page, [research-phone-keyboard.md](research-phone-keyboard.md):
`interactive-widget=resizes-content` in the viewport tag, and the taskbar hidden while the keyboard is up on a
touch-only phone, checked by the owner on the Android phone.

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

4. **Windows on a touch tablet.** From 600 px up a window opens at its default size, so a 768 tablet shows Calendar
   as a 720x560 box over the icons. (a) Keep floating windows. (b) Open maximised on a touch-only screen at any width,
   as iPadOS and ChromeOS's tablet mode do, the restore button kept. The walk would pick (b).
5. **The Code Editor on a phone.** Monaco does not support mobile browsers, so selection and typing are unreliable
   by touch. (a) Leave it. (b) On a touch-only phone, open text files in Notepad's editor with a note saying why.
   (c) Hide the Code Editor from Start on a phone.
6. **Calendar's first view on a phone.** (a) Month, as today: 52 px cells, no room for an event's name. (b) Agenda,
   as Android's Calendar opens on a schedule on a small screen.

## Findings: the apps (part 2)

P, T, L as above; every finding held in both Apricot looks and the Classic dark spot checks. "Kit sizes" means the
kit's `Button` (25 px, or 20 px as an icon), `Toggle` and tab rows on a touch screen, all fixed by A5.

| App | Second screen | Verdict | What breaks, where | Shot (`<viewport>-<look>/`) | Fix |
| --- | --- | --- | --- | --- | --- |
| Browser | Sign out of every site | Kit sizes (P, T) | Back, Forward, Reload and sign-out are 20 px; the confirm's Close 24 px. | `phone-390-dark/app-browser.png` | A5 |
| Calculator | Sci | Fails (P); kit sizes (T) | Keys are 32 px tall under a 500 px empty display at 390; memory keys 20 px with 10 px MC/MR; mode tabs 28 px. | `phone-390-dark/app-calculator.png` | A2, A5 |
| Calendar | New event | Passes (P) but small; kit sizes (T) | Month fits at 390 and 360; the dialog scrolls inside at 360x640, Save last. The footer note is 10 px, two lines in a one-line band, cut. Toolbar 22 to 29 px. | `phone-360-dark/app-calendar-dialog.png` | A5, owner 6 |
| Clock | Alarms | Hover-only (P, T); kit sizes | Removing a city or an alarm shows only on hover. Weekday toggles 20 px with 10 px letters; tabs 25 px. | `phone-390-dark/app-clock.png` | A6, A5 |
| Code Editor | Open a file | Kit sizes (P, T) | File, Edit, View 25 px; the file dialog is S2's. Monaco by touch is owner 5. | `phone-390-dark/app-code-editor.png` | A5, S2 |
| Diff | Choose left file | Kit sizes (P, T) | View toggles 20 px; the empty state's text touches both window edges at 390. | `phone-390-light/app-diff.png` | A5, S2 |
| File Manager | New folder | Fails (P); kit sizes (T) | The places pane takes 170 of 390 px; the list scrolls sideways (219 of 344 shown at 390, 189 at 360) and cuts Modified; at 360 the toolbar scrolls too (358 of 387); its icons are 14 px; New Folder wraps to two lines. Opening is a double-click, row actions show on hover, the row menu is right-click (Android's long press sends it, an iPhone's does not). | `phone-390-dark/app-file-manager.png` | A1 |
| Image Viewer | Open an image | Passes but the file dialog | — | `phone-390-dark/app-image-viewer.png` | S2 |
| Media Player | — (nothing open) | Passes | — | `phone-390-light/app-media-player.png` | — |
| Notepad | Open a file | Passes but the file dialog | The empty state's hint is 10 px. | `phone-390-dark/app-notepad.png` | S2, A5 |
| Paint | New canvas | Fails (P); kit sizes (T) | The 800x600 canvas scrolls sideways (359 of 820 shown at 390); tools and actions 20 px, colours 16 px; the colours take a second toolbar row; a tapped button's tooltip stays over the title band. | `phone-390-dark/app-paint.png` | A3, A5 |
| Settings | — (Change password is a form) | Passes | As approved 2026-11-13; long, and it scrolls. | `phone-390-dark/app-settings.png` | — |
| Snipping Tool | Open a saved capture | Type (all) | 10 px hints, one saying "Esc to cancel" on a phone. | `phone-390-dark/app-snipping-tool.png` | A5 |
| Sticky Notes | New note | Hover-only (P, T); kit sizes | A note's controls in the list show only on hover; Change colour 27x21. | `phone-390-dark/app-sticky-notes-dialog.png` | S8, A5 |
| System Log | — | Type (all); kit sizes | The 10 px status line; filter chips 25 px, Refresh 27x21. | `phone-390-dark/app-logs.png` | A5 |
| System Monitor | Processes | Fails on touch; type (all) | End is a bare 13 px `<button>` beside every process; "peak" is 8 px, "(this OS)" 9, the readouts 10. | `phone-390-dark/app-system-monitor-dialog.png` | A5 |
| Terminal | — | No touch path (P) | A phone's keyboard has no Esc, Tab, Ctrl or arrows, so Ctrl+C, completion and history are out of reach; right-click pastes. | `phone-390-dark/app-terminal.png` | A4 |

Every app's window opens maximised and inside the screen on a phone, at its default size and clamped from 600 px up,
and fits at 1024x600 (the Code Editor's 960x620 default becomes 960x544). On a tablet the title-band buttons are 32x28
(S6). The only double-click with no other path is Files' open; Notepad's split and Files' pane reset also drag.

## The app fixes

1. **A1 Files on a phone.** Under 600 px the places pane becomes a sheet behind a Places button, as Android's Files
   does; a row shows the name with size and date on a second line, so nothing scrolls sideways; on a touch-only
   screen a tap opens and a long press opens the row menu; the toolbar keeps Home, New Folder and Upload and folds
   the rest into a More menu.
2. **A2 Calculator's keypad fills the window.** The keys share the height left under the display, at least 44 px on
   touch, as Android's calculator does.
3. **A3 Paint on a phone.** A canvas wider than the window opens zoomed to fit; the colours fold into one swatch
   button that opens the palette; the tool column and actions take touch sizes.
4. **A4 The Terminal's extra keys.** On a touch-only screen a row of 44 px keys sits under the terminal: Esc, Tab,
   Ctrl and Alt (sticky until the next key), the four arrows and Paste, as Termux's extra keys do.
5. **A5 Kit controls take touch sizes.** On a touch-only screen the kit's `Button`, `Toggle` and tab rows are at least
   44 px (a minimum, so an app's `h-5 w-5` icon button grows too); `text-nano`, `-micro` and `-tiny` rise to the 12 px
   floor as label, control and body already do; a tap opens no tooltip. Toolbars that then overflow wrap, as System
   Log's does; Calendar's footer note wraps; System Monitor's End becomes a kit icon button. Fixes every "kit sizes"
   and "type" row above.
6. **A6 Clock on touch.** A city's and an alarm's Remove show at rest on a touch-only screen.

## Every brief filed, ranked

Harm first: what cannot be used, then what has no touch path, then what is cut or scrolls sideways, then sizes. Each
brief has before and after shots at 1280x800 light and 390x844 dark and `node cli.ts imbatranim-os server` as its owner
step.

| Rank | Brief | Fix |
| --- | --- | --- |
| 1 | [132](../briefs/done/132-a-dialog-never-runs-off-the-screen.md) | S1 |
| 2 | [133](../briefs/done/133-the-file-dialog-fits-a-phone.md) | S2 |
| 3 | [134](../briefs/done/134-notifications-and-toasts-on-a-touch-screen.md) | S4 |
| 4 | [135](../briefs/done/135-files-on-a-phone.md) | A1 |
| 5 | [136](../briefs/done/136-the-phone-desktop-never-scrolls-sideways.md) | S3 |
| 6 | [137](../briefs/done/137-the-phones-keyboard-resizes-the-desktop.md) | S5 |
| 7 | [138](../briefs/done/138-the-terminal-has-extra-keys-on-a-phone.md) | A4 |
| 8 | [139](../briefs/done/139-sticky-notes-stay-reachable-on-a-small-screen.md) | S8, Sticky Notes' row |
| 9 | [140](../briefs/done/140-paint-fits-a-phone.md) | A3 |
| 10 | [141](../briefs/done/141-a-touch-tablet-takes-the-touch-sizes.md) | S6 |
| 11 | [142](../briefs/done/142-kit-controls-take-touch-sizes.md) | A5 |
| 12 | [143](../briefs/done/143-widgets-on-every-screen.md) | S7 |
| 13 | [144](../briefs/done/144-clock-on-a-touch-screen.md) | A6 |
| 14 | [145](../briefs/done/145-the-task-strip-keeps-the-current-task-in-view.md) | S9 |
| 15 | [146](../briefs/done/146-calculators-keypad-fills-the-window.md) | A2 |
| 16 | [147](../briefs/done/147-the-cover-screen-on-touch.md) | S10 |
| 17 | [148](../briefs/done/148-the-palette-on-touch.md) | S11 |
| 18 | [149](../briefs/done/149-alt-tab-wraps.md) | S12 |

The board was not reachable from the session that filed them, so none has a ticket yet (see the brief's outcome).
