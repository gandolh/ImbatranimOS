# Brief 271: An open GTK 4 app follows a new icon set at once

**Depends on:** none. Not beside 226, which answers on the same D-Bus name, nor 270.

**Builder:** Opus: what a toolkit does with a new answer is only known from a run, and more than icons could move.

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
