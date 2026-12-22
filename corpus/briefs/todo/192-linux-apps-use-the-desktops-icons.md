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
