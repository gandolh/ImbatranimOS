# Brief 271: An open GTK 4 app follows a new icon set at once

**Depends on:** none. Not beside 226, which answers on the same D-Bus name.

**Builder:** Opus: the portal answers for every setting of GTK 4 after this, and one wrong value changes the text or the
title bar of every GTK 4 app.

**Drawing:** design/271-an-open-gtk-4-app-follows-a-new-icon-set/, approved 2026-12-26.

**Before you start:** run `brief-board guide`.

Written again on 2026-12-26. The first version stopped by its own rule, because more than the icons moved. The owner
then said yes to the one change a person sees that the working way brings. What the first try measured is in the note
at the end, and its code was not kept in the repo.

## Context

Change the icon set, or go from light to dark, with a GTK 4 app open: the desktop and GTK 3 apps follow at once, and
the GTK 4 app keeps its old icons until it is started again. After this it follows within two seconds.

GTK 4 asks our Settings portal only when the bus lists `org.freedesktop.portal.Desktop` as a service it can start, and
the image has no such service file. Once the bus lists it, GTK 4.24.1 takes every setting from the portal. A setting
that the portal lacks gets GNOME's default, not the value from GTK 4's own file. So the portal has to answer every
setting with the value that GTK 4 uses today. The first try did that by hand for eleven keys, and in light mode both
GTK 4 apps were the same to the pixel.

One change comes with the icons and can't be left out. On a dark desktop a plain GTK 4 app, one without libadwaita,
gets a dark window, because GTK 4 reads the mode from the same answer that libadwaita needs. Today such an app stays
light and takes its icons from the dark variant, so with Fluent they are pale on a light ground.

## Decisions

All settled. None is open.

- **The backend writes the service file into the session's runtime folder,** under `dbus-1/services/`, before it
  starts the bus. Its command is one that fails. The backend owns the name itself, so an app that asks a moment too
  early gets a quick error and does what it does today.
- **The portal answers every key that GTK 4 asks a portal for.** The list is the table in GTK 4.24.1's Wayland
  backend, which pairs each key with a name of `GtkSettings`. Read it in the source, as section 7 of
  `corpus/wiki/research-linux-icon-themes.md` did, and write the list on the decisions page.
- **A value comes from GTK 4's own file when the file has it,** and otherwise it is the value GTK 4 uses today.
  `gtk-4.0/settings.ini` in the session's config home holds what a person or an app wrote, and brief 270 keeps those
  lines byte for byte. A font or a button layout written there shows in an app today, so it has to show after this
  too. The portal reads the file at each `Read` and `ReadAll`, so an app started later gets what the file says at that
  moment, as it does today.
- **Today's values are measured, not copied.** `gtk4-query-settings` on a bus without the service file gives them, in
  light and in dark. The first try's eleven are in the note at the end and are a place to start.
- **The measure is that list.** With the change, `gtk4-query-settings` prints the same lines as without it in light
  mode. In dark mode only the lines that carry the mode differ.
- **A plain GTK 4 app goes dark with the desktop** (owner, 2026-12-26). Its icons then fit, and `toolkitIconThemes`
  gives GTK 4 the mode's variant already. Nothing else may move. If a font, a title bar, the cursor, a file dialog or
  the opening of links changes in any app of the walk, stop and write what moved.
- **The text editor's file dialog sat one pixel higher in the first try.** Find the cause before anything else is
  built. A setting that differs gets its answer. If the lists are equal and the pixel stays, stop and report it with
  both pictures.
- **The portal signals a change for `icon-theme` alone,** when the set or the mode changes. It doesn't watch the
  file.
- **The files stay.** An app outside a desktop session still reads them, and stored data stays as it is.

## Files you OWN

- `apps/backend/src/modules/linux-apps/dbus/settings.ts`, `apps/backend/src/modules/linux-apps/dbus/settings.spec.ts`,
  `apps/backend/src/modules/linux-apps/dbus/bus.integration.spec.ts`
- `apps/backend/src/modules/linux-apps/session-bus.service.ts`
- A new file beside `settings.ts` that reads GTK 4's key file, with its spec
- `corpus/wiki/decisions-linux-apps-icons.md` and `corpus/wiki/status-linux-apps-layer.md` (both have room)

## Files you must NOT touch

- `infrastructure/Dockerfile`, `apps/backend/src/modules/linux-apps/toolkit-icons.ts`, `apps/backend/src/modules/pty/`

## What to do

1. Measure today. Save the list of `gtk4-query-settings` in light and in dark, on a bus without the service file, and
   capture the four apps of the walk: GNOME Text Editor, which has libadwaita, Transmission, which is plain GTK 4,
   Firefox and FeatherPad, which is Qt. Take each in light and dark, freshly started, with its file dialog open.
2. Read GTK 4.24.1's table and write down every key, its type and the `GtkSettings` name it stands for.
3. Write the tests first: `ReadAll` answers every key of the table, a key that the file sets wins over today's value,
   the change of set or mode sends one signal for `icon-theme`, and the bus lists the name as one it can start.
4. Build it, and compare the two lists of step 1 with the new ones.
5. Walk the four apps again. Change the set and the mode with both GTK 4 apps open. Then give the home a GTK 4 file
   with a font and a button layout of its own, and start both apps again.
6. Type a letter with a dead key in the text editor, and click a link in an About dialog, before and after.
7. Write on the decisions page what the portal answers and why, and take "keeps its icons until its next start" off
   the status page.

## Acceptance

- `gdbus` reads `icon-theme` from the portal on a real session bus and prints the set's name.
- An open GTK 4 app shows the new set within two seconds, by its captures.
- `gtk4-query-settings` prints the same list before and after in light mode. In dark mode the outcome names each
  line that differs, and each of them carries the mode.
- In light mode the captures of the four apps are the same to the pixel before and after. In dark mode only
  Transmission's window differs, and it looks as in the drawing.
- With a font and a button layout in GTK 4's own file, a newly started app shows both, before and after.
- The dead key gives the same letter and the link opens the same way, before and after.
- `npm run check` exits 0.

## Owner steps

- `node cli.ts imbatranim-os all` from vps-deploy. Then open Transmission, or another plain GTK 4 app, and change the
  icon set and the mode in Settings.

## Owner decisions

- Settled 2026-12-26 (owner): a plain GTK 4 app may go dark with the desktop. Which keys the portal answers and where
  their values come from are the controller's calls.

## Note from the first try (2026-12-26)

The first version of this brief had the portal answer `icon-theme` and nothing else, on the belief that a key it
doesn't give stays with the app's own file. It was written and tried in the dev container. The icons did follow: an
open GNOME Text Editor and an open Transmission showed Fluent's icons two seconds after the change of set, and the
portal answered the set's name to `gdbus`.

**What moved with them,** in both GTK 4 apps. With the service file alone, and no new key at all, the list of settings
changed the same way.

| Setting                        | Today                     | With the portal                             |
| ------------------------------ | ------------------------- | ------------------------------------------- |
| Font                           | Sans 10                   | Adwaita Sans 11: larger text, wider windows |
| Title bar buttons              | minimise, maximise, close | close alone                                 |
| Cursor theme                   | none named                | Adwaita                                     |
| Font smoothing and hinting     | the font files' own       | both off                                    |
| Input method                   | chosen by GTK             | `simple`                                    |
| A plain GTK 4 app in dark mode | light                     | dark                                        |

**How it was measured.** GTK's own `gtk4-query-settings` on a bus with and without the service file, in light and
dark. Then the same walk on a build without and with the change: the two apps, Firefox and FeatherPad, a change of set
and of mode with a GTK 4 app open, a fresh start in light and dark, and the file dialog. Firefox's window was the same
to the pixel in dark. Its light pictures and its file dialog can't be compared, because its first-run pages differed.
FeatherPad opens 10 px shorter at each start, without the change too, and nothing else was seen to move in it.

**The second try, which this brief builds.** The portal also answered these keys, with the values on the right. In
light mode both windows were the same to the pixel, with their three buttons, and the icons followed within two
seconds. In dark mode Transmission went dark and its icons fitted. The text editor was as today, but its file dialog
sat one pixel higher.

| Group                              | Key                     | Value                          |
| ---------------------------------- | ----------------------- | ------------------------------ |
| `org.gnome.desktop.interface`      | `font-name`             | `Sans 10`                      |
| `org.gnome.desktop.interface`      | `gtk-theme`             | `Default`                      |
| `org.gnome.desktop.interface`      | `cursor-theme`          | `default`                      |
| `org.gnome.desktop.interface`      | `cursor-size`           | 24                             |
| `org.gnome.desktop.interface`      | `cursor-blink-timeout`  | 10                             |
| `org.gnome.desktop.interface`      | `font-antialiasing`     | `grayscale`                    |
| `org.gnome.desktop.interface`      | `font-hinting`          | `slight`                       |
| `org.gnome.desktop.interface`      | `gtk-im-module`         | empty                          |
| `org.gnome.desktop.wm.preferences` | `button-layout`         | `menu:minimize,maximize,close` |
| `org.gnome.desktop.sound`          | `input-feedback-sounds` | true                           |

**Not tried in either:** typing with an input method, the opening of links, and a GTK 4 file with a person's own
values.

**What does not work.** A fixed theme name in GTK 4's file, whose own `Inherits` line changes, moves nothing in an
open app, after eight seconds and a click. The app takes the new set at its next start, as today.

## Outcome (2026-12-26)

Built, 1.820.0. An open GTK 4 app follows a change of the icon set or of the mode within two seconds, and a plain one is dark on a dark
desktop, as drawn. One line of the acceptance can't be met as it is written: the list of settings in light mode. Ready for deploy (`all`).

- **Where things are.** `dbus/gtk4-settings.ts` reads GTK 4's own file and holds today's values, `dbus/settings.ts` answers them beside the
  desktop's four, and `session-bus.service.ts` writes the service file before it starts the bus. What the portal answers and why is on
  [the decisions page](../../wiki/decisions-linux-apps-icons.md#gtk-4-takes-every-setting-from-our-settings-portal).
- **The one pixel was no setting.** GTK 4 saves one size of the file dialog for all its apps: the text editor saves a height of 372, and
  Transmission's dialog raises it to 374. The desktop opens a window in the middle at first, so 2 px more height is 1 px further up. Today's
  build with 374 in the home gives the first try's second picture to the pixel. The first try had walked twice on one home.
- **The list in light mode isn't the same: 10 of its 57 lines differ,** because a portal can't say "not set". Seven change nothing that is
  drawn, by GTK's source: `gtk-xft-antialias` and `gtk-xft-hinting` (-1, now 1), `gtk-xft-hintstyle` (now `hintslight`), `gtk-xft-rgba` (now
  `none`), `gtk-xft-dpi` (-1, now 98304), `gtk-cursor-theme-name` (now `default`) and `gtk-im-module` (now empty). Three are the desktop's
  look: `gtk-interface-color-scheme` (now light), `gtk-interface-contrast` (now no preference) and `gtk-accent-color` (now a colour). In dark
  mode the same ten differ. Of these, two have another value than in light: the mode, and the accent, which has a shade for each mode.
- **Cursor size 0, not the first try's 24:** that number came from a line another walk had left in the home.
- **Four apps, light and dark, each with its file dialog, before and after.** Both walks started from the same home. In light mode all
  four are the same to the pixel. In dark mode only Transmission differs, and its window is the drawing's to the pixel. In the walk three
  dialogs also differed in the minute of the walk's own folder and in a blinking caret. Taken again with the folder's time fixed, they are the same.
- **Both GTK 4 apps open through a change of set and of mode:** two seconds later each is, to the pixel, what a fresh start draws. Before,
  they kept their old icons.
- **A file with Serif 14, two buttons in another order and a resolution of its own:** both apps show it, the same to the pixel before and
  after, and the file is unchanged.
- **The dead key gives the same letter before and after, but the wrong one:** `e` for an acute accent and `e`, in the text editor. AltGr itself
  works. The fault is older than this brief and is left as it was. The link in Transmission's About dialog opens Firefox with its address both times.
- **Tests first:** eight were red on the old code. Then 25 rules broken one at a time, each seen by a test.
- `npm run check` exits 0 (2,687 backend tests, 257 end-to-end ones, 1,271 of the shell).
- **The controller's call on the list (2026-12-26): accepted as built.** The list was the measure for "nothing else may move", and a portal
  has no way to answer "not set", so those ten lines can't be equal. What the measure stood for holds by the captures: in light mode the four
  apps and their file dialogs are the same to the pixel, also with a file of a person's own, and in dark mode only the plain GTK 4 app
  differs. The accent reaches a plain GTK 4 app as a setting, and GTK 4's own theme draws its selection in its own blue before and after. The
  dead key is [a todo](../../todos/a-dead-key-gives-the-plain-letter-in-a-gtk-4-app.md) now.
