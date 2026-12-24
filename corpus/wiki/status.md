---
summary: Dated snapshot (2026-11-06) of imbatranimOS, per area; brief 88 (2026-11-13) built the estate redesign, "Start, opened wide", ready for deploy — identity is the machine's own single-owner sign-in (Ward dropped 2026-10-07), the desktop shell and its keyboard focus (fixed 2026-10-27/28), the add-ons and the system-handle seam, the Marketplace (URL installs, suites, kit apps) and the office apps moved to imbatranim-office (2026-10-28), the proxied Browser, the docs site; the two themes, Apricot by default and Classic (built 2026-11-03, not deployed); the Linux apps layer (briefs 01-06, built on its own branch and merged 2026-11-03, not deployed; detail in status-linux-apps-layer.md); 45-47 done 2026-11-06 (the phone's keyboard types into a Linux app, ready for test; Open with offers Linux apps; Linux apps follow the mode and accent, both ready for deploy); briefs 22-30 and 32 and 34-36 built 2026-11-03/04 on branch claude/tender-franklin-h8lc35 (PR 2, merged: the dev image, five fixes, startIn and on-demand servers for kit apps (kit 1.2.0), a turbo cap, four Linux apps follow-ups); 33 done 2026-11-06 (Linux windows sharp on HiDPI screens, ready for deploy; the scale capped at 2 the same day); 39 done 2026-11-06 (Linux apps' sound in the tab, the host as each session's sound server, ready for deploy); 40 done 2026-11-06 (a tray volume and mute over all sound, kit 1.3.0, ready for deploy); 43 done 2026-11-06 (Settings → Updates for Linux apps, the pin moved at runtime with Go back, ready for test); 31 done 2026-11-05 (X11 apps through Xwayland, which comes with the first app that speaks X11); the theme follow-ups 16-21 are done; briefs 37-44 written 2026-11-04 from the last open todos, 37, 38, 41, 42 and 44 done 2026-11-05 (production's own Compose profile; a crashed desktop layer hides itself; plain-text copy and paste with Linux apps; a session bus with notifications; the VPS cap's numbers and Linux apps first under it); what the owner owes and where the history lives.
updated: 2026-12-25
---

# Status — 2026-11-03

**The web OS is built and in daily use.** One container is the computer: Alpine
and Node, the desktop and the API on one port, everything as the unprivileged
`imbatranim` user, home in a named volume ([architecture.md](architecture.md)).
`origin/main` is at `4ac70e3`; the local commits after it (`621c4dd` and the
briefs reset) are not pushed. The reset commit is version 1.67.0. Brief numbering
restarted at 01 on 2026-11-02 (see [log.md](../log.md), "Briefs reset").

## By area

- **AI tells in the UI text and look** (researched 2026-12-01 in brief 124, built 2026-12-05 in [brief 152](../briefs/done/152-unslop-the-ui-text-and-look.md), ready for deploy). [ai-tells.md](ai-tells.md): the dashes, the two-name pairs and the look's stripes and tracked capitals are gone, with the owner's calls (UK spelling, sentence-case editor menus, spelled-out errors, `Checking your session.`). The add-ons' 9 and 10 px text reached 11 px in [brief 153](../briefs/done/153-the-add-ons-text-reaches-11-px.md) (2026-12-10, 1.572.0, ready for deploy).
- **The house style and the gate** (2026-11-11, brief 86, local commits, not deployed). Prettier at 120, one root ESLint config, one web tsconfig base, `npm run check` and `check:fast`; the backend keeps decorators and TypeScript 5.9. **The redesign** (2026-11-13, brief 88, local commits 1.317.0 to 1.332.0, ready for deploy). "Start, opened wide" from the estate redesign board: a two-pane Start and a phone sheet, Solway for names, dark selection as a deep fill, a phone layout under 600 px (56 px taskbar, maximized windows), the kit's bottom sheet; Playwright checks run against the dev container. **Apricot over kit styles** (2026-11-19, brief 92, 1.353.0, ready for deploy): the `apricot:` variant is raised like `phone:`, so an open kit app's stylesheet can't undo the shell's Apricot styles. **Kit focus, motion and Classic dark** (2026-11-19, brief 91, 1.355.0 to 1.359.0, ready for deploy): the ghost Button, a bare Input and ScrollArea ring on focus, colour transitions and the File Manager's spinners are motion-safe only, Classic's accents are lifted in dark (hue kept, dark ink on them), and kit menu rows are 44 px under 600 px; imbatranim-apps brief 17 syncs the kit to `c9f2735`. **Error mark** (2026-11-19, brief 94, 1.366.0, ready for deploy): an invalid kit Input draws a circle-alert mark besides the red border; imbatranim-apps syncs the kit to `57781e5`. **Shell motion and phone fit** (2026-11-19, brief 96, 1.368.0 to 1.371.0, ready for deploy): every spinner is motion-safe, kit menus scroll inside the space left and take `closeOnClick`, workspace buttons are 44 px on a phone, the `Input` error cue follows both signals; `SHARED_KIT_VERSION` stays 1 (`closeOnClick` is an added optional prop; the controller reverted 96's bump to 2, which would have made the desktop refuse every installed kit app), imbatranim-apps syncs the kit to `215c91b`. See [decisions-themes.md](decisions-themes.md) and [ui-conventions.md](ui-conventions.md). Brief 97 (2026-11-19, `a2e7636`, 1.376.0, ready for deploy): a vertical kit `ScrollArea` no longer grows to its widest row, so a row's `truncate` applies and Tab onto it keeps `scrollLeft` at 0. Warnings left: `!` in tests, `process.env` in the backend, 57 import cycles. Since 2026-12-22 `npm run check` runs house-style 1.10.0's vendored runner ([brief 179](../briefs/done/179-house-style-1-10-0-the-vendored-check-runner.md), 1.671.0). Brief 87 (2026-11-12, local commits): core imports no Base UI, the kit grew six components, `body` is 13 px on a 16 px root, Light / Dark / System, `check-base-ui` strict at 0. See [decisions-house-style.md](decisions-house-style.md). Brief 132 (2026-12-08, 1.527.0, ready for deploy, [brief 132](../briefs/done/132-a-dialog-never-runs-off-the-screen.md)): the kit `Dialog` caps its height and width to the screen and the taskbar and scrolls its body, Close is 44 px on touch; imbatranim-apps syncs the kit to `2852eaf4`. Brief 133 (2026-12-08, 1.529.0, ready for deploy, [brief 133](../briefs/done/133-the-file-dialog-fits-a-phone.md)): the file dialog fills the screen under 600 px (places wrap above the list, the name field and Save at the foot) and its places, Up, rows, name field and Save are 44 px on a touch-only screen; from 600 px up it keeps 520x340. Brief 134 (2026-12-08, 1.532.0, ready for deploy, [brief 134](../briefs/done/134-notifications-and-toasts-on-a-touch-screen.md)): the notification panel opens whole on the first tap on a touch screen (its part now loads with the Tray; a lazy panel was shown after the popover had placed the empty box), under 600 px it is a bottom sheet above the taskbar, html and body clip so nothing widens the page, and Remove shows at rest with the panel's and toasts' controls 44 px on a touch-only screen. Brief 135 (2026-12-08, 1.535.0, ready for deploy, [brief 135](../briefs/done/135-files-on-a-phone.md)): under 600 px the File Manager is one pane, with its places in a Places bottom sheet, two-line rows (the name over size and date), Places, Home, New Folder and Upload in the toolbar and the rest in More, and a listing that scrolls up and down only; on a touch-only screen a tap opens a row and a long press selects it and opens its menu, while a mouse keeps click to select and double-click to open. Brief 136 (2026-12-09, local commits, ready for deploy, [brief 136](../briefs/done/136-the-phone-desktop-never-scrolls-sideways.md)): the phone desktop grid adds rows for the cells a pinned icon covers, so the icon layer never scrolls sideways, and an icon label uses the whole 80 px cell with each word ending in an ellipsis instead of breaking mid-word. Brief 137 (2026-12-09, 1.541.0, ready for test, [brief 137](../briefs/done/137-the-phones-keyboard-resizes-the-desktop.md)): the viewport tag takes `interactive-widget=resizes-content`, and on a touch-only screen with a field focused and the height 150 px under its tallest the taskbar hides and `taskbarHeight()` answers 0; the owner's Android check is open ([research-phone-keyboard.md](research-phone-keyboard.md)). Brief 138 (2026-12-09, 1.543.0, ready for deploy, [brief 138](../briefs/done/138-the-terminal-has-extra-keys-on-a-phone.md)): on a touch-only screen the Terminal has a row of 44 px keys under the terminal (Esc, Tab, a sticky Ctrl and Alt, the four arrows, Paste) that send what a keyboard would through xterm's input and never take the focus; with a mouse there is no row. Brief 154 (2026-12-09, 1.546.0, ready for deploy, [brief 154](../briefs/done/154-a-trashed-dotfile-can-be-restored-and-deleted-behind-the-dot-path-deny.md)): restoring or deleting a trash entry takes its id in a JSON body (`POST files/trash/restore` and `/remove`), so a trashed dotfile still works behind vps-deploy 55's dot-path deny; ship it before or with that Caddyfile. Brief 139 (2026-12-09, 1.549.0, ready for deploy, [brief 139](../briefs/done/139-sticky-notes-stay-reachable-on-a-small-screen.md)): a sticky note is drawn whole inside the desktop it is shown on while its stored place is kept, and on a touch-only screen its header buttons and the list's controls are 44 px and shown at rest. Brief 141 (2026-12-09, 1.551.0, ready for deploy, [brief 141](../briefs/done/141-a-touch-tablet-takes-the-touch-sizes.md)): a `touch:` variant (hover none, pointer coarse) gives a touch tablet the phone's touch sizes at any width: a 56 px taskbar with 48 px buttons, 44 px workspace pips, a 48 px title band with 44 px buttons, 48 px Start search and foot buttons, and a 44 px floor on kit menu rows; a mouse screen and the phone layout are unchanged. Brief 142 (2026-12-09, 1.552.0 to 1.553.0, ready for deploy, [brief 142](../briefs/done/142-kit-controls-take-touch-sizes.md)): on a touch-only screen the kit's `Button`, `Toggle` and `Tab` are at least 44 px and icon buttons 44x44, nano, micro and tiny text rise to 12 px on a coarse pointer, and a tap opens no kit tooltip; kit `Input`, `Select` and `Checkbox` stay under 44 px, and imbatranim-apps syncs the kit to 01d12239. Brief 140 (2026-12-09, 1.556.0, ready for deploy, [brief 140](../briefs/done/140-paint-fits-a-phone.md)): Paint opens a canvas bigger than its window zoomed to fit (the zoom menu has Fit and keeps 100%); under 600 px the colours fold into one swatch button and fill, stroke size and zoom into an Options popover, so the toolbar is one row of 44 px buttons and nothing scrolls sideways; on a touch tablet the swatches are 44 px and the tool column scrolls in height. Brief 143 (2026-12-10, 1.558.0, ready for deploy, [brief 143](../briefs/done/143-widgets-on-every-screen.md)): a new widget takes the first place no other widget covers, rows from the top and each from the right margin; the widgets' text is at the 11 px floor, and Remove shows at rest on touch, 44 px. Brief 144 (2026-12-10, 1.560.0, ready for deploy, [brief 144](../briefs/done/144-clock-on-a-touch-screen.md)): Clock's Remove on a world clock and on an alarm shows at rest on a touch-only screen, 44 px. Brief 145 (2026-12-10, 1.562.0, ready for deploy, [brief 145](../briefs/done/145-the-task-strip-keeps-the-current-task-in-view.md)): the task strip scrolls the focused window's task into view and fades a cut end; at 360 and 768 the strip is narrower than one task, so the task is centred but not whole (the owner's call 1). Brief 146 (2026-12-10, 1.564.0, ready for deploy, [brief 146](../briefs/done/146-calculators-keypad-fills-the-window.md)): on a phone Calculator's display keeps the height its value needs and the key rows of Basic, Sci and Prog share the rest; a wider window is unchanged. Brief 147 (2026-12-10, 1.566.0, ready for deploy, [brief 147](../briefs/done/147-the-cover-screen-on-touch.md)): the cover screen's Uncover is sign-in's primary button, 48 px on a phone, and Log off is a 44 px row on touch. Brief 148 (2026-12-10, 1.568.0, ready for deploy, [brief 148](../briefs/done/148-the-palette-on-touch.md)): the command palette's name and path end in an ellipsis in their row, so the results never scroll sideways, and its rows and field are 44 px on touch. Brief 149 (2026-12-10, 1.570.0, ready for deploy, [brief 149](../briefs/done/149-alt-tab-wraps.md)): Alt+Tab wraps its cells into rows that fit the screen and never scrolls sideways. **Tests on a busy machine** (2026-12-24, 1.724.0, tests only, [brief 187](../briefs/done/187-tests-that-hold-on-a-busy-machine.md)): seven tests wait for the thing and not for a time, and the backend's `test` and `test:e2e` pass beside 16 spinning processes. **No import cycles outside the desktop** (2026-12-24, 1.725.0, [brief 186](../briefs/done/186-the-backend-has-no-import-cycles.md)): `InstalledRow` has a file of its own, and dependency-cruiser's `no-circular` is an error everywhere but `apps/core`, whose knot of 34 files stays a warning.
- **Dependencies** (2026-12-14, [brief 169](../briefs/done/169-security-updates-uploads-live-connections-node-24-24-0-and-the-wayland-host.md), [brief 171](../briefs/done/171-node-26-15-0-and-npm-11-21-3-in-the-image-and-locally.md) and [brief 170](../briefs/done/170-the-linux-apps-move-to-nixos-26-11-before-26-05-ends.md), 1.617.0 to 1.630.0, ready for deploy). house-style 1.9.0, multer 2.5.0, ws 8.23.2, better-sqlite3 13.2.0 (prebuilt, its install script denied), serde_json 1.0.157 in the Wayland host; Node 26.15.0 and npm 11.21.3, the image on `node:26.15.0-alpine3.24` (Alpine 3.25's nix is broken); `npm audit` 75 to 4, then 2 once typedoc and its minimatch 10 were dropped (2026-12-15); DOMPurify inside Monaco is explained in [decisions-house-style.md](decisions-house-style.md); axios 1.23.0 and parse5 8.1.1 since 2026-12-23 ([brief 237](../briefs/done/237-the-app-groups-move-to-the-apps-newest-commit-and-three-advisories-close.md)); `domutils` 4.1.2 through the folder package `vendor/domutils-compat/` since 2026-12-24, and no `domutils` in `npm audit` ([brief 238](../briefs/done/238-the-docs-build-takes-domutils-through-a-layer-of-our-own.md), [decisions-house-style.md](decisions-house-style.md)); `semver` 6.3.2 and 7.8.6 since 1.735.0 (2026-12-24, [brief 239](../briefs/done/239-semver-moves-to-6-3-2-and-7-8-6.md)), so DOMPurify under Monaco is all that `npm audit` still names; the Wayland host builds without `cgmath` since 1.744.0 (2026-12-24, [brief 241](../briefs/done/241-the-wayland-host-builds-without-cgmath.md)); the kiosk ISO and `iso/` are gone (2026-12-15). The Linux apps' pin is NixOS 26.11 (`nixos-26.11.2320.ff8c1669a92f`; Firefox 162.0, GIMP 3.2.8, LibreOffice 26.8.3.1); installed apps move from Settings → Updates, not at boot, and Updates offers Rebuild when a newer image pin left them on an older build (2026-12-16, [brief 173](../briefs/done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md)) ([status-linux-apps-layer.md](status-linux-apps-layer.md)).
- **Touch screens** (2026-12-11, briefs 166 and 167, 1.609.0, ready for deploy). A phone shows one toast at a time; a
  touch-only screen of any width has the one workspace button and opens windows maximised. On a phone the Code Editor
  hands files of 1 MiB or less to Notepad and Calendar opens on Agenda; folder icons reach 4.8:1 in all four looks.
  On a phone a windows button with the open-window count replaces the task strip and opens the windows sheet
  ([brief 168](../briefs/done/168-the-windows-sheet-on-a-phone.md), 2026-12-15, 1.646.0, ready for deploy). Each row of the sheet opens the task menu, from a ⋮ button or a long-press ([brief 177](../briefs/done/177-the-windows-sheet-opens-the-task-menu.md), 2026-12-20, 1.662.0, ready for deploy).
- **Identity** (2026-10-07). One sign-in, the machine's own, everywhere: a
  single owner claims the machine on first visit, gated by `SETUP_TOKEN` where
  it is set (the deploy requires one); scrypt hashes, an `imb_session` cookie
  whose hash is stored, per-address backoff; a restore ends every session. A start undoes a restore that was cut short before it opens the database; one it can't undo, or one without its database beside an earlier restore's old files, stays closed and names their folder (2026-12-24, ready for deploy).
  Ward's module, variables and token refresh are gone. The cover screen hides
  the desktop and is not a lock. Shared-origin risk accepted: a script on a
  sibling app can send requests the browser signs with `imb_session`
  ([decisions-estate-era.md](decisions-estate-era.md)).
- **The shell.** A Windows-7-classic layout in two themes (2026-11-03,
  [decisions-themes.md](decisions-themes.md)): Apricot, the default (cream,
  pastel accents, soft corners, Figtree, a sunset-hills wallpaper), and Classic
  (flat black and white with crimson, square, Space Grotesk), each light or
  dark, picked in Settings → Appearance (built in briefs 08-15, not yet
  deployed), with an Icons row since 2026-12-24 (brief 191, ready for deploy: our own set, or Fluent or WhiteSur downloaded on demand; Files and the desktop take folders and file types from it, brief 193; a GTK app's own buttons and file dialogs draw from the set too, brief 192, Qt apps keep Qt's icons; Linux apps' text is DejaVu Sans and no longer the maths face, brief 242). Workspaces, startup apps, default apps and Open with,
  notifications, the palette and global search
  ([ui-conventions.md](ui-conventions.md)). Keyboard focus follows the
  window the owner raised or opened, from the taskbar, Alt+Tab (also over a
  Terminal), Start or the palette, and a click that opens another window
  leaves it in front (2026-10-27 to 2026-10-28); since 2026-11-03 `openApp`
  itself gives a window it raises the keyboard, whoever called it. An app's window opens where its last one was closed in that browser, and in the middle the first time ([brief 213](../briefs/done/213-windows-remember-their-size-and-place.md), 2026-12-24, ready for deploy).
- **Add-ons and the seam** (2026-08-06). Each app gets an injected `system`
  handle and imports nothing from core; per-window error boundaries; an
  ephemeral session with durable dotfiles ([os-layering.md](os-layering.md)), read before the desktop opens ([brief 199](../briefs/done/199-settings-are-read-before-the-desktop-opens.md)). Unsaved text in an editor asks before a reload or Back ([brief 198](../briefs/done/198-unsaved-text-is-never-dropped-without-a-question.md), 2026-12-23, ready for deploy) and before Log off ([brief 228](../briefs/done/228-log-off-asks-about-unsaved-text.md), 2026-12-24, ready for deploy), and a sticky note keeps what you type ([brief 196](../briefs/done/196-a-sticky-note-keeps-what-you-type.md)); over 10,000 characters it says so and waits. A file that isn't UTF-8 opens in the three text editors as windows-1250 and is saved as it was, and one with a NUL byte stays read-only ([brief 229](../briefs/done/229-old-text-files-can-be-edited.md), 2026-12-24, ready for deploy, after [brief 200](../briefs/done/200-editors-dont-damage-text-they-cant-read.md)). Text typed while Diff reads a file stays, and a first save no longer takes Notepad back ([brief 233](../briefs/done/233-what-you-type-while-a-file-loads-or-saves-stays.md), 2026-12-24, ready for deploy). Two deletes at once both reach the Trash ([brief 195](../briefs/done/195-two-deletes-at-once-both-reach-the-trash.md), 2026-12-23, ready for deploy). A restored file keeps its extension ([brief 184](../briefs/done/184-a-restored-file-keeps-its-extension.md)). A file named with a dash can be compressed ([brief 185](../briefs/done/185-a-file-named-with-a-dash-can-be-compressed.md)). A file with a percent sign or a backslash in its name is that file in every call ([brief 197](../briefs/done/197-a-name-with-a-percent-sign-means-that-file.md)). One file chosen from a tar comes out alone, whatever letters its name has ([brief 243](../briefs/done/243-one-file-chosen-from-a-tar-comes-out-whatever-its-name.md), 2026-12-25, ready for deploy). A save through a link writes the file behind it ([brief 234](../briefs/done/234-saving-through-a-link-writes-the-file-behind-it.md)). Files says what is wrong with a name or a place ([brief 236](../briefs/done/236-files-says-what-is-wrong-with-a-name-or-a-place.md)). A file replaced by an upload goes to the Trash ([brief 230](../briefs/done/230-a-file-replaced-by-an-upload-goes-to-the-trash.md)). Copies get a number in their own folder, and Files and the desktop share one clipboard ([brief 231](../briefs/done/231-copies-beside-the-original-and-one-clipboard.md)). An archive keeps a backslash in a name ([brief 235](../briefs/done/235-an-archive-keeps-a-backslash-in-a-name.md)).
- **The Marketplace** (2026-10-06 to 2026-10-27). The in-repo catalog installs
  apps from other repos at pinned commits; any public GitHub repo with an
  `imbatranim.json` installs natively once verified or trusted (2026-11-09),
  and the prebuilt, sandboxed kind is retired (2026-11-09); one catalog entry
  can install several apps; kit apps render in the desktop's own tree with the
  shared UI kit, refuse plainly, rebuild at the same ref, start loading when
  their window opens, and open at sign-in when they are startup apps
  ([decisions-marketplace.md](decisions-marketplace.md),
  [decisions-marketplace-suites.md](decisions-marketplace-suites.md)). Git's backend works in a folder inside a repository ([brief 182](../briefs/done/182-git-works-in-a-folder-inside-a-repository.md), 2026-12-24, ready for deploy).
- **Office** (2026-10-28). The built-in Docs, Slides, Sheets, PDF Viewer and
  norPDF are retired for imbatranim-office's apps through the Marketplace
  (pinned at `909c321`); an office file with Office not installed says where to
  get it ([decisions-office-suite.md](decisions-office-suite.md)).
- **The Browser** (2026-10-04). On its own proxy origin, security-reviewed.
- **Docs site** (2026-10-19). Docusaurus with the same base and URLs, light only, local search. Since 1.734.0 (2026-12-24, ready for deploy) the backend reference shows `src/…` paths and opens on the backend's own README ([brief 240](../briefs/done/240-the-backend-reference-shows-repository-paths.md)):
  Compodoc starts in `apps/backend`, its output folder is emptied first, and `check-reference-paths.mjs` fails the build on a page that names a folder of the machine.
- **Deploy.** `vps-deploy` redeployed it on 2026-10-07 with `SETUP_TOKEN`
  required; the move to its own host (code 2026-10-22) has no recorded deploy.

## Open briefs

01-06, the Linux apps layer, are done and merged into `main` on 2026-11-03
(PR 1, `0cba6ab`): Nix in the image with Firefox, the Wayland host, input,
popups, the Linux apps pane, lifecycle and sleep. What each proved, with
sizes, and 89 (2026-11-17, fixed 2026-11-19, video as VP8, ready for deploy): [status-linux-apps-layer.md](status-linux-apps-layer.md). Since 2026-12-24 a Linux window that nothing can be seen of goes quiet, and the idle cover comes no sooner for it (brief 208, ready for deploy). Whether a graphics chip should encode that video is brief 204, open until the owner runs its trial (built 2026-12-23): [research-video-encoding-on-the-graphics-chip.md](research-video-encoding-on-the-graphics-chip.md).

45-47 (2026-11-06, one wave on `main`): 45 (`30a16e7`, 1.175.0, ready for
test) the phone's keyboard types into a Linux app, the host speaking
text-input-v3 itself, a prototype whose real-phone checks are the owner's; 46
(`209747d`, 1.177.0, ready for deploy) Open with offers the installed Linux
apps, launchers carrying their file types and `shared-mime-info` joining the
image; 47 (`6113d57`, 1.176.0, ready for deploy) Linux apps follow the
desktop's mode and accent through the Settings portal on the session bus. The
wave's verify gate found the kit map missing `useSystemSound` (`8b371ae`,
1.174.0). Decisions in
[decisions-linux-apps-input-files-look.md](decisions-linux-apps-input-files-look.md).

48 (2026-11-06, `7378699`, 1.185.0, ready for deploy): X11 apps share the clipboard (CLIPBOARD text both ways) and
show their own cursors (a PNG and hotspot, protocol 9). A paste over 64 KiB into xterm stalled until brief 83
(2026-11-09) patched smithay's INCR path. Brief 84 (2026-11-09, `5a9211c`, ready for deploy) bridges PRIMARY
too: X11 and Wayland apps share one, the tab's pasted text fills it, and it never goes to the tab. Same file as 45-47.

08-15, the two themes, were built 2026-11-03 on `main` (1.70.0 to 1.86.0) and deploy together; each brief's outcome is
in `briefs/done/`, and 15's lists the owner's steps and six design questions. 07 (research) is superseded by the
grill.

16-21, all done 2026-11-03, are the owner's answers to those questions (grilled 2026-11-03,
[decisions-themes.md](decisions-themes.md)), run one at a time on `main` and
deployed with 08-15:
a Monaco theme from the tokens (16), rounded inset list rows in Apricot (17),
warm shadows (18), rounded boxes inside windows (19), the accent focus ring
(20), and Settings on a phone (21).
22 (done 2026-11-03, on this run's branch) makes the dev image survive a
version bump: `npm ci` runs on version-free manifests, the dev stage no
longer re-owns `node_modules`, and `npm run dev` (`scripts/dev.mjs`) has
Compose watch version-free copies. A version-only rebuild went from 4 min
31 s to 4 s.

23-36 were written on 2026-11-03 from the open todos, in an estate-wide grill with the owner. A run on branch
`claude/tender-franklin-h8lc35` (PR 2, merged into `main`) built thirteen of them, with 22, on 2026-11-03 and
2026-11-04; each outcome is in `briefs/done/`. 23-27 are small fixes (the Linux apps pane in Apricot, the tray and
Sticky Notes reading a wrong answer as nothing, Files' listing, `openApp` giving the keyboard, the native-module
strip); 28 and 29 give imbatranim-office `startIn` (kit 1.1.0) and `system.server.request()` (kit 1.2.0); 30 caps
turbo at half the cores; 32, 34, 35 and 36 are Linux apps follow-ups (a US or Romanian layout, window places kept
across a reload, Start entries in the browser's language, video regions as JPEG).

31 is done (2026-11-05, `e365ca8`): X11 apps open through Xwayland, on a
session's first X client, installed with the first app that speaks X11
([decisions-linux-apps-built.md](decisions-linux-apps-built.md)). 33 is done
(2026-11-06, `26dc24e`, ready for deploy): Linux windows draw at the screen's
pixels (scale: the ratio's ceiling); X11 apps stay at 1. The owner capped the
scale at 2 the same day (`031b56b`, ships with 33): a phone at a ratio of
about 3 draws at 2, a little soft, under the VPS's memory cap. The
imbatranim-apps plan (briefs 63-76, 2026-11-06) is in
[status-imbatranim-apps.md](status-imbatranim-apps.md).

37-44 were written 2026-11-04 from a grill with the owner; each outcome is
in `briefs/done/`. Done 2026-11-05: 37 production's own Compose profile; 38
a crashed desktop layer hides itself; 41 plain-text copy and paste with Linux
apps; 42 a session bus per session, with Linux apps' notifications in the
OS; 44 the VPS cap (1 GiB / 1 CPU), Linux apps killed first. Done
2026-11-06: 39 (`4acbf07`, ready for deploy) Linux apps' sound in the tab,
the Wayland host as each session's PulseAudio-protocol server, sent as Opus
([decisions-linux-apps-built.md](decisions-linux-apps-built.md)); 40
(`d3da0e7`, ready for deploy) a tray volume and mute, `system.sound` (kit
1.3.0); 43 (`da8ae12`, ready for test) Settings → Updates moves the pin and
every Linux app together, with Go back; the live Update is the owner's walk.
No ISO is planned since 2026-12-15: imbatranimOS is a server on a host OS, in a container for now ([decisions-estate-era.md](decisions-estate-era.md)). Briefs 98-116 (filed 2026-11-20 from [research-ghostty.md](research-ghostty.md)) are open, in the run order of [decisions-terminal.md](decisions-terminal.md): safe pastes and links, hidden windows that stop polling, a Terminal that survives a reload, bash and shell marks, taskbar progress and attention, and measured work on the renderer, PTY batching and the Wayland host. Done: 98 (every paste checked, 2026-11-22), 99 (links open http and https only), 100 (hidden windows stop polling), 101 (the measuring recipe, [how-we-measure.md](how-we-measure.md)), 102 (a reload or a drop keeps the shell for 30 s), 103 (measured, not built: an exact screen restore costs 3.7 times the CPU, [research-reattach-screen.md](research-reattach-screen.md)), 104 (bash is the Terminal's shell), 105 (shell marks: OSC 133 and 7, titles on the window), 106 (a long command's end is a toast; closing asks while one runs), 107 (prompt jumps, a click moves the cursor in the command), 108 (a Terminal opens in a folder: Files, and Ctrl+Shift+N), 109 (taskbar buttons show progress and ask for attention), 110 (a Linux app asks for attention), 111 (terminal programs learn the light or dark mode), 112 (the Wayland host's agent rules), 113 (measured, not built: WebGL on headless Chromium's software GL, [research-webgl-renderer.md](research-webgl-renderer.md)), 114 (measured, not built: batching PTY frames cost more CPU than it saved, [research-pty-batching.md](research-pty-batching.md)), 115 (measured, not built: an encoder thread can't close half the video's latency gap on one CPU, [research-host-encoder-thread.md](research-host-encoder-thread.md)), 116 (a stream-stats overlay for Linux windows). Briefs 98-116 are all closed. Briefs 117-120 (2026-11-24, ready for deploy): 117 pins the Dockerfile's syntax line to 1.28.0 (the host stage's cache mounts stay: a rebuild 2.1 times faster, under its 3 times bar, and they keep the build cache flat); 118 lets a Marketplace app install from its published build, checked by SHA-256 against the descriptor (imbatranim-office, killed by the 1 GiB cap when built, installs in 4.6 s; imbatranim-apps' `npm run prebuilt` makes the archive, the owner publishes it); 119 makes the kit's Tooltip mount Base UI only while open (a wheel step in a 20,000-file folder -24%); 120 ships Firefox's policy file (one window's PSS -15% under the cap). Briefs 121-122 (2026-11-25, from the performance sweep's rounds 36 and 44), measured and not built: 121's folder copy ran at `cp -a`'s pace but 48% under `fs.cp` against a 50% bar; 122's GC after a zip job gave back 130 MiB at rest and made the next job 16% slower, where 5% was allowed. Brief 123 (2026-11-25, 1.491.0, ready for deploy): the core build prints no warnings; the desktop's entry chunk is 410.9 kB (from 620.6) with Start's menu, the palette, the notification list, the file picker and the Linux windows code loading when first needed, and Monaco stays whole under a 2,800 kB warning limit, since split by size it crashed the Code Editor. Brief 125 (2026-12-04, ready for deploy): on a touch-only device a tap opens a desktop icon and icons do not drag; a long press opens the desktop, icon, task, workspace and Start-row menus (kit `useLongPress`, additive); both roots use `h-dvh`; the desktop has a web app manifest and icons, so Android can install it. The owner's Android and iPhone checks are open ([ui-desktop-layer.md](ui-desktop-layer.md)). Brief 126 (2026-12-04, 1.503.0, ready for deploy): the desktop draws `~/Desktop`; app icons are launcher files naming the app (never `Exec=`), seeded once in place on the first sign-in after the deploy, a new app gets one launcher once, Start has Add to desktop, Files opens a launcher's app, and the folder is listed every 15 s (5 s missed the at-rest bar; the owner is asked whether to go back) ([decisions-desktop.md](decisions-desktop.md)). Brief 127 (2026-12-04, 1.514.0, ready for deploy): the desktop and Files share one New submenu (Folder…, a row for each type an installed app opens, the files in `~/Templates`, Empty file…), each new file opens in its app, and desktop items rename (F2; a launcher keeps its file name and place) and go to the Trash (Delete, without asking: the owner may overrule) ([ui-desktop-layer.md](ui-desktop-layer.md)). Brief 128 (2026-12-04, ready for deploy): dropping desktop icons on a folder moves their launchers into it (a clash leaves the item with one notice), and the item menu's Move to does it from a phone or the keyboard. Brief 129 (2026-12-04, research): what still breaks on a phone and a small screen, walked at six viewports in both looks, the shell in part 1 and all 17 apps in part 2 ([research-phone-and-small-screens.md](research-phone-and-small-screens.md)); it filed briefs 132-149, ranked, and six calls for the owner; the phone's keyboard rule is [research-phone-keyboard.md](research-phone-keyboard.md), built by 137. Brief 130 (2026-12-04, ready for deploy): Ctrl+1…4 jump workspaces beside Ctrl+Alt+1…4, a Linux window gives them up; the desktop menu's Full screen takes Chromium's keyboard lock; Ctrl+Alt+End opens a Power dialog with Start's Cover screen and Log off; what a browser lets through is [browser-key-limits.md](browser-key-limits.md). The owner's checks in Chrome and Firefox are open. Brief 131 (2026-12-20, 1.666.0, ready for deploy, [brief 131](../briefs/done/131-an-icon-pack-for-the-built-in-apps.md)): the 17 built-in apps draw icons from one pack in the kit, drawn to `design/icon-pack/DESIGN.md`, each a tile in its app's hue that follows the theme and mode; imbatranim-apps syncs the kit to `ae1c31a`. Brief 178 (2026-12-21, research, [research-linux-icon-themes.md](research-linux-icon-themes.md)): the pack can ship as one freedesktop icon theme per look and community themes can come from nixpkgs on demand; five todos, three owner questions on the board. 189 (2026-12-22, 1.678.0, ready for deploy) the backend finds an icon in an installed Linux icon theme; the desktop doesn't ask yet, which is 191's work ([brief 189](../briefs/done/189-the-backend-finds-an-icon-in-a-theme.md)). 190 (2026-12-22, 1.680.0, ready for deploy) the image also holds the app icons as four Linux icon themes, one per look ([brief 190](../briefs/done/190-our-icons-ship-as-a-linux-icon-theme.md)). 232 (2026-12-24, 1.720.0, ready for deploy) a switch in Start gives the Terminal's lines to screen readers ([brief 232](../briefs/done/232-the-terminal-has-a-switch-for-screen-readers.md)).

## Owed by the owner

- Push imbatranim-office's `main` (to `1b4394f` or later), then this repo,
  then deploy the two themes (briefs 08-21) and the Linux apps layer (01-06)
  together with vps-deploy
  (`node cli.ts imbatranim-os all`). The README images are already retaken
  in Apricot light (2026-11-03). The Office catalog entry pins
  `1b4394f` (2026-11-05: Save as in the file's folder, the suite a `service`
  whose server only CAD starts on its first DWG, Sheets' save waiting for the
  first calculation), which only exists locally until the push. The office
  kit is synced to this repo's `3dd0a8d`. Hollow needs nothing: it doesn't
  use the kit.
- Linux apps, in Chrome on the dev container: open an app beside Firefox
  playing a video, a few times. Chromium crashed there before the fade-only
  change and once in five after (brief 04); Chrome with a GPU may not at all.
- After brief 33's deploy: a Linux app on a screen whose `devicePixelRatio`
  is above 1 is sharp and follows a page zoom (at most scale 2: on a phone
  near ratio 3 it is a little soft, by choice).
- After briefs 39 and 40's deploy, in a normal Chrome and on the Android
  phone: a video in Firefox is heard after one click in the desktop, sound
  and picture together; the tray's slider and mute move it and the media
  player alike, and a reload keeps them (the walks had no real speakers).
- Before Linux apps go on at the VPS: set the cap from
  `infrastructure/README.md` ("the container cap": `mem_limit: 1g`,
  `memswap_limit: 1g`, `cpus: 1.0`) in vps-deploy's `imbatranim-os` stack
  (brief 44; vps-deploy's brief 16, written 2026-11-05, not built).
- Copy and paste with Linux apps (brief 41), in a normal Chrome on the dev
  container: copy text in Firefox and paste it into Notepad and into a page
  outside the OS; copy text outside and Ctrl+V it into Firefox (Chrome asks
  for clipboard permission once). The headless walk could only use a stand-in
  clipboard.
- Brief 45, on the Android phone: which focus strategy raises the keyboard
  (`localStorage` `imbatranim.linuxTouchFocus`, "on-tap" by default or
  "after-enable") and how fast; a typed, a swiped and an autocorrected word;
  Backspace in an empty field; the email and password keyboards. After the
  next image build (brief 46): Open with on an `.odt` finds LibreOffice.
- Linux apps, in Chrome on the dev container: a hidden tab carrying no
  frames (the walk could only simulate hiding), and the keys the browser
  keeps (brief 03's list).
- Delete the old local development database at `data/db.sqlite` in the repo
  root (gitignored): it is from before the Ward move and still holds the old
  password hash. Delete any old downloaded `imbatranim-home-*.tar.gz` backups
  too (start fresh, decisions-estate-era.md).
- After the deploy that dropped Ward: claim the machine at the OS's address
  with the `SETUP_TOKEN` from vps-deploy's `secrets/imbatranim-os.env` and a new
  password, then remove the `imbatranim-os` app from Ward's console, which also
  drops its grants and service keys. `WARD_APP_KEY` in that secrets file is
  unused.
- Human checks left on the Browser: search past a CAPTCHA, audio, and a real
  site sign-in across a reload.

## Open todos

Saving an emptied file and a menu row's lost focus became [brief 150](../briefs/done/150-saving-an-emptied-file-works.md) and [brief 151](../briefs/done/151-a-menu-row-that-opens-a-dialog-keeps-focus.md) on 2026-12-05 (done, ready for deploy); the unslop todo became [brief 152](../briefs/done/152-unslop-the-ui-text-and-look.md) the same day; two blocked since 2026-11-20 (ghostty-web once libghostty tags 1.0, grapheme clusters once xterm's addon is stable, in `todos/blocked/`). The last open one, xterm's Shift+Insert (it pasted PRIMARY, which the host didn't bridge), became [brief 84](../briefs/done/84-linux-apps-share-the-primary-selection.md)
(2026-11-09, `5a9211c`, ready for deploy): Linux apps share PRIMARY and a desktop copy fills it; highlights never reach the desktop clipboard. The two URL-app todos are closed.
The imbatranim-apps todos were promoted to briefs 63-76 on 2026-11-06 (their
questions stay in each todo). Briefs 48 and 49 came from the last two Linux apps todos the same day.
Briefs 77, 80 and 81 (2026-11-09, `6968428`, `7e79924` and `95b331d`, ready for deploy): a restore runs the data moves at once; set-aside data asks the owner at sign-in (download as `.tar.gz` or clean out); a lone `.gz`, `.xz` or `.bz2` unpacks beside itself and Extract to… starts in the archive's folder (kit 1.8.0). Brief 82 (2026-11-09, `a857f57`, ready for deploy): the sandboxed URL app path is retired; a version 1 `imbatranim.json` is refused at the check, and a leftover install lists as "No longer supported" with Uninstall only (game-engine `2de99ac6` drops Hollow's prebuilt copy). Brief 85 (2026-11-10, `dcdb648`, 1.293.0, ready for deploy): Base UI pinned at 1.9.0 in the kit and the desktop, one lockfile copy, no source change; the seven-screen walk is not done. Brief 93 (2026-11-19, `2e3b4bf`, 1.348.0, ready for deploy): a lone `.xz` or `.bz2` counted 0 bytes into an empty file on a busy server, the decompressor done before its output had a reader; it has one from the start now. Brief 90 (2026-11-19, `9740ad8`, `4f46428`, `abd3549`, 1.350.0, ready for deploy): Image Viewer has a By date view, a grid of the folder's photos by local day from Exif or the modified time, and next and previous follow date order after a grid open; thumbnails are the full files, a thumbnail endpoint is a later todo. Brief 95 (2026-11-19, `18c3168`, 1.363.0, ready for deploy): a failed folder listing makes the grid say Couldn't read this folder with Retry, not No images. Restoring a backup (2026-12-23, [brief 181](../briefs/done/181-restoring-a-backup-keeps-what-came-after-it.md) and [brief 194](../briefs/done/194-a-backup-of-an-ordinary-home-restores.md), ready for deploy): a backup of an ordinary home restores onto the same home, with its links, its files with two names and up to 200,000 files and folders; what came after the backup stays; one backup or restore runs at a time; an app without its build is offered for a reinstall.

## History

The first forty-six pieces of work, one line each:
[build-record-2026-07.md](build-record-2026-07.md). The narrative to
2026-08-06: [status-history.md](status-history.md). The sweeps after it:
[backlog-2026-07-31.md](backlog-2026-07-31.md),
[feature-exploration-2026-08-06.md](feature-exploration-2026-08-06.md),
[backlog-2026-08-07.md](backlog-2026-08-07.md). Everything since:
[log.md](../log.md).
