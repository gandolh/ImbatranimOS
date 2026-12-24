# Brief 192: Linux apps use the desktop's icons

**Depends on:** 190 and 191.

**Builder:** Opus: three toolkits, each with its own settings file, checked in real apps.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22, after the owner answered its open questions the same day. Calls marked (planner) are Claude's. Line
numbers are from that day.

## Context

A Linux app such as Firefox draws its own icons from a Linux icon theme, whatever the desktop shows. After this brief
it uses the theme the desktop has chosen, light or dark.

Each toolkit reads the theme's name from its own place. Section 7 of [the
research](../../wiki/research-linux-icon-themes.md) tried GTK 3 and read the source of GTK 4 and Qt 6. The backend
already reacts to a change of look for the settings portal
(`apps/backend/src/modules/linux-apps/session-bus.service.ts:47`).

## Decisions

All settled. None is open.

- **GTK 3 through the GSettings keyfile** (planner, as tried in the research): Linux apps get
  `GSETTINGS_BACKEND=keyfile`, and the theme's name goes into `~/.config/glib-2.0/settings/keyfile`.
- **GTK 4 through `~/.config/gtk-4.0/settings.ini`**, and GTK 3 builds without schemas through `gtk-3.0/settings.ini`.
- **Qt only if it changes nothing but icons** (planner). It needs `XDG_CURRENT_DESKTOP=KDE` and `kdeglobals`. Measure
  first what else that switches: file dialogs, fonts, colours, shortcuts. If it changes more than icons, Qt stays as
  it is and the finding goes to the wiki.
- **Only the one key is written.** Everything else in those files is the user's and stays as it is.
- **No GSettings value may get lost.** The variable moves all of an app's GSettings to the keyfile, not only the
  icons.

## Files you OWN

- `apps/backend/src/modules/linux-apps/`: a new file that writes the theme's name, `session-bus.service.ts`, and their
  specs
- `apps/backend/src/modules/pty/pty.constants.ts` (`terminalEnv`) and its spec
- `corpus/wiki/decisions-linux-apps-input-files-look.md`, `corpus/todos/`

## Files you must NOT touch

- `apps/core/`, `apps/wayland-host/`, `packages/ui/`

## What to do

1. In the dev container, change a setting in a GTK 3 app, close it, and see whether it is kept today and where. If
   apps keep settings in dconf now, the keyfile would hide them. Then leave GTK 3 out, and write a todo with what you
   found.
2. Write the name when the look, the mode or the icon choice changes, and once at start. Write each file beside itself
   and rename it.
3. Set the variable for apps started from Start and from the Terminal.
4. Check that an app's own buttons keep their icons. Our themes hold app icons only, so a file dialog's folder and
   arrow icons must still come from somewhere.
5. Measure Qt as decided above.

## Acceptance

- One real app for each toolkit, before and after, with our icons and with Fluent, in light and dark. No icon is
  missing that was there before.
- A change of theme reaches an app started after it. Say whether a running app follows.
- A spec shows that a settings file with other keys and comments keeps them.
- `npm run check` exits 0.

## Outcome (2026-12-24)

Done in the commit ending in "(brief 192)", 1.740.0. Ready for deploy. GTK 3 and GTK 4 apps draw their own buttons and
file dialogs from the set the desktop shows; Qt stays as it is. The calls are in
[the decisions page](../../wiki/decisions-linux-apps-input-files-look.md).

- **Step 1, before any code.** Mousepad 0.7.0 (GTK 3.24.52), started from Start: "show hidden files" switched on in its
  file dialog, the app closed and started again, and the files were hidden again. The app loads the dconf module, the
  image has no dconf service, and the home got no `dconf` folder and no keyfile. Mousepad's own preferences are in
  `~/.config/Mousepad/settings.conf`, a keyfile of its own that the variable doesn't reach. Nothing is kept in dconf
  today, so GTK 3 is in.
- **No GSettings value is lost.** The same run with the change: the app had `GSETTINGS_BACKEND=keyfile`, the setting
  was in the keyfile beside `icon-theme`, hidden files were still shown after a new start, and the entry was still
  there after every later change of theme. A home that has a dconf database gets no variable.
- **What is written.** `linux-apps/toolkit-icons.ts` writes one key in each of three files, at start and at every
  change of the look, the mode or the icon choice: GLib's keyfile and `gtk-3.0/settings.ini` for GTK 3,
  `gtk-4.0/settings.ini` for GTK 4. `terminalEnv` adds the variable, so Start and the Terminal both carry it.
- **Found in the captures and repaired:** under Fluent in dark, Mousepad's toolbar and its file dialog were blank. A
  GTK 3 window stays light and the dark variant draws its small icons light. GTK 3's two files now always name the
  light variant; GTK 4's follows the mode.
- **Found by the gate and repaired:** a machine whose database is missing did not start, because the start read the
  saved look. It now starts and leaves the files as they are.
- **Qt, measured with FeatherPad 1.6.4 on Qt 6.12.1.** `XDG_CURRENT_DESKTOP=KDE` and `kdeglobals` changed nothing
  without `KDE_SESSION_VERSION`. With it the icons changed and so did the selection colour in menus and lists. Fonts,
  the shortcuts in the menus, the save prompt's button order and single click stayed. More than icons changes, so Qt
  keeps Qt's own icons.
- **A change of theme** reaches an app started after it. A running GTK 3 app follows at once; a running GTK 4 app
  keeps what it read at its start.
- **No icon is missing** that was there before, in Mousepad and in GNOME's Text Editor (GTK 4), with our icons and
  with Fluent, in light and dark, main window and open file dialog. Our own themes hold app icons only, and the two
  apps drew their toolbars and file dialogs from Adwaita as before. The captures stayed out of git.

**Different from the brief:** the light variant for GTK 3 in dark mode; no variable in a home with a dconf database,
and a `GSETTINGS_BACKEND` the backend was started with stays; `linux-apps.service.spec.ts` got one test, for the Start
launch. The apps were installed through the Linux apps install route, not by clicks in the pane: Mousepad brought
49.5 MB, Text Editor 44.4 MB, FeatherPad 358.2 MB, and Fluent was in the store already.

**For the next briefs:** `terminalEnv` now reads whether `<config>/dconf/user` exists, so give its base a `HOME` in a
spec. What is left is in [the todo](../../todos/what-linux-apps-icons-left-open.md).

**Checks run:** `npm run check` in the dev container, in a folder of our own with a fresh `npm ci` (exit 0 on the
second run; the first failed on the four `missing-database` e2e tests named above; the backend has 2228 tests, 31 of
them new, and its e2e stayed at 254), each rule broken once to see its test fail (29 breaks, 29 caught),
`npm run check:fast` on the host (exit 0), `bash corpus/lint.sh` (exit 0). **Checks skipped:** the image build and
its health check, the controller's step. **Owner steps:** from the vps-deploy checkout,
`node cli.ts imbatranim-os all`; then open a GTK app's file dialog under Fluent in dark and say if an icon looks wrong.

**Checked again after the build (2026-12-24, planner):** the gate and every test, none from the cache, in the dev
container with a home of their own (the backend's 2228 tests and its 254 e2e tests passed). The production image
built from this commit starts healthy at 60 MiB, holds the four ImbatranimOS themes in `/usr/local/share/icons`, and
its home has the three files naming `ImbatranimOS-Apricot-Light` after the first start. The captures show one thing
this brief did not cause: a GTK app's menus and file lists are set in a serif maths font.
[Brief 242](../todo/242-linux-apps-stop-drawing-their-text-in-the-maths-font.md) has the reason and the repair.
