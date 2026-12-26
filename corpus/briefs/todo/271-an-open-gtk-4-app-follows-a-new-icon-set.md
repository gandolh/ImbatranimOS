# Brief 271: An open GTK 4 app follows a new icon set at once

**Depends on:** none. Not beside 226, which answers on the same D-Bus name, nor 270.

**Builder:** Opus: what a toolkit does with a new answer is only known from a run, and more than icons could move.

**Stopped 2026-12-26 by its own rule, nothing built:** more than icons moved. What moved and the question for the owner are
in the note at the end.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Change the icon set, or go from light to dark, with a GTK 4 app open: the desktop and GTK 3 apps follow at once, and
the GTK 4 app keeps its old icons until it is started again. After this it follows too.

GTK 4 reads the name from a file at its start (`apps/backend/src/modules/linux-apps/toolkit-icons.ts:162`). It would
ask our Settings portal, but only when the bus lists `org.freedesktop.portal.Desktop` as a service it can start, and
the image has no such service file (section 7 of `corpus/wiki/research-linux-icon-themes.md`, read there from GTK
4.24.1's source). Our portal is on every session's bus already and answers `org.freedesktop.appearance` only
(`apps/backend/src/modules/linux-apps/dbus/settings.ts:60` and `:164-173`). Not tried.

## Decisions

All settled. None is open.

- **The backend writes the service file into the session's runtime folder,** where D-Bus looks for services that come
  and go, before it starts the bus. So the image, the home folder and the dev container stay as they are.
- **Its command is one that fails.** The backend owns the name itself; an app that asks a moment too early then gets a
  quick error, and does what it does today.
- **The portal also answers `icon-theme` under `org.gnome.desktop.interface`,** with the name that the GTK 4 file
  gets, and signals a change. It answers no other key of that group: a key it doesn't give stays with the app's own
  file.
- **Only icons may move.** If the fonts, the cursor, the file dialog or the opening of links change in any app of the
  walk, stop and write what moved.
- **The files stay.** An app outside a desktop session still reads them, and stored data stays as it is.
- **No drawing:** the icons are the ones the same app shows today after a restart.

## Files you OWN

- `apps/backend/src/modules/linux-apps/dbus/settings.ts`, `apps/backend/src/modules/linux-apps/dbus/settings.spec.ts`,
  `apps/backend/src/modules/linux-apps/dbus/bus.integration.spec.ts`
- `apps/backend/src/modules/linux-apps/session-bus.service.ts`
- `corpus/wiki/decisions-linux-apps-icons.md` (it has room)

## Files you must NOT touch

- `infrastructure/Dockerfile`, `apps/backend/src/modules/linux-apps/toolkit-icons.ts`, `apps/backend/src/modules/pty/`

## What to do

1. Show it first in the dev container with a GTK 4 app that has icons in its header bar: change the set and capture.
   Then write the service file by hand and ask the bus for its list of startable names. If the name isn't there, stop
   and say so.
2. Add the key and the signal to the server, then the file.
3. Capture the same four apps before and after, in light and dark: one with libadwaita, one plain GTK 4 app, Firefox
   and one Qt app.
4. Write on the decisions page what the plain GTK 4 app does in dark mode: whether its window goes dark decides
   whether the dark icons are right for it. Nobody has tried one yet.

## Acceptance

- `gdbus` reads `icon-theme` from the portal on a real session bus and prints the set's name.
- The open GTK 4 app shows the new set within two seconds, by its captures.
- Apart from the icons, the captures of the four apps are the same before and after.
- `npm run check` exits 0.

## Note (2026-12-26): stopped, more than icons moved

The change was written and tried in the dev container, and its code is not in the repo. The icons do follow: an open GNOME
Text Editor (libadwaita) and an open Transmission (plain GTK 4) showed Fluent's icons in the pictures taken two seconds after
the change of set, and the portal answered the set's name to `gdbus`.

**What moved with them,** in both GTK 4 apps, because the decision "a key it doesn't give stays with the app's own file" is not
what GTK 4.24.1 does. Once the bus lists the portal's service, GTK 4 takes every setting from the portal, and one that the
portal lacks gets GNOME's default. With our service file and no new key at all the list of settings changed the same way.

| Setting | Today | With the portal |
| --- | --- | --- |
| Font | Sans 10 | Adwaita Sans 11: larger text, wider windows |
| Title bar buttons | minimise, maximise, close | close alone |
| Cursor theme | none named | Adwaita |
| Font smoothing and hinting | the font files' own | both off |
| Input method | chosen by GTK | `simple` |
| A plain GTK 4 app in dark mode | light | dark |

**How it was measured.** GTK's own `gtk4-query-settings` on a bus with and without the service file, in light and dark. Then the
same walk on a build without and with the change: the two apps, Firefox and FeatherPad (Qt), a change of set and of mode with a
GTK 4 app open, a fresh start in light and dark, and the file dialog. Firefox's window was the same to the pixel in dark. Its
light pictures and its file dialog can't be compared, because its first-run pages differed. FeatherPad opens 10 px shorter at
each start, without the change too, and nothing else was seen to move in it. The opening of links was not tried.

**Seen on the way, today's behaviour:** a plain GTK 4 app keeps a light window on a dark desktop, but its icons come from the
dark variant. With Fluent they are pale on a light ground and hard to see.

**What is open:**
- **No way was found that moves only the icons.** A fixed theme name in GTK 4's file, whose own `Inherits` line changes, moves
  nothing in an open app, after eight seconds and a click. It takes the new set at its next start, as today.
- **One way moves the icons and one thing more.** The portal also answers the settings above with the values GTK 4 uses today.
  Tried with the same pictures: in light mode both windows are the same to the pixel, with their three buttons, and the icons
  follow within two seconds. In dark mode the plain GTK 4 app goes dark and its icons fit. libadwaita apps are as today; the
  text editor's file dialog sat one pixel higher. It can't leave the plain app light, because GTK 4 reads the mode that
  libadwaita needs. A font or cursor that a person wrote into GTK 4's own file would lose to the portal, unless the backend
  reads that file and answers with it. Typing with an input method was not tried.

**The question for the owner:** may a plain GTK 4 app go dark with the desktop? If yes, this brief is written again for the
second way, with a drawing. If no, it is closed, and an open GTK 4 app keeps its icons until its next start.
