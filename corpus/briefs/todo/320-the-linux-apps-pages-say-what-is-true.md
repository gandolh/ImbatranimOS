# Brief 320: The pages about Linux apps say what is true today

**Depends on:** none. 321 corrects the line on notifications too: the later one finds it done.

**Builder:** Sonnet: lines of text, each checked in the code.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Some lines about Linux apps describe the desktop as it was weeks ago. They say that copy and paste doesn't reach X11
apps and that a click on a notification does nothing, and both have worked since briefs 48 and 49. This brief corrects
those lines and nothing else.

Read on the pages for this brief:

- `docs/architecture.md:86-88` says that copy and paste and an X11 app's own mouse cursor don't cross yet.
- `docs/architecture.md:107-108` says that a click on a Linux app's notification does nothing yet.
- `corpus/wiki/research-linux-icon-themes.md:157` leaves out `KDE_SESSION_VERSION`, which Qt needs too
  (`corpus/wiki/decisions-linux-apps-icons.md:97-98`).
- `corpus/wiki/decisions-linux-apps-input-files-look.md:52` says that the Settings portal serves only
  `org.freedesktop.appearance`. Since brief 271 it answers GTK 4's settings too, and since brief 226 the file dialog.
- `apps/backend/src/modules/linux-apps/toolkit-icons.ts:25-26` sends the reader to
  `decisions-linux-apps-input-files-look.md` for Qt. That text is in `decisions-linux-apps-icons.md` now.
- `.claude/rules/wayland-host.md:35` says that smithay has one patch. `apps/wayland-host/vendor/README.md` lists two.
- No page says what a GTK 3 app that paints itself dark gets: the light theme's dark icons, because GTK 3 has one name
  for all its apps (`toolkitIconThemes`, `apps/backend/src/modules/linux-apps/toolkit-icons.ts:144`).

## Decisions

All settled. None is open.

- **`docs/architecture.md` says what works:** text copies to and from X11 apps as with every Linux app, X11 apps show
  their own cursors, and a click on a notification runs what the app gave it to do.
- **Dated pages keep their record.** The correction goes in as a short clause with its date, inside the line that is
  there.
- **The dark GTK 3 app gets one *Limit* line** on `corpus/wiki/decisions-linux-apps-icons.md`, which has room.
- **The rule file sends the reader to the vendored README for the changes** and gives no count, so it can't go stale
  again.
- **The research page has two lines left** under the lint's limit, so its clause goes inside the table's row.

## Files you OWN

- `docs/architecture.md`, `.claude/rules/wayland-host.md`
- `corpus/wiki/research-linux-icon-themes.md`, `corpus/wiki/decisions-linux-apps-input-files-look.md`,
  `corpus/wiki/decisions-linux-apps-icons.md`
- `apps/backend/src/modules/linux-apps/toolkit-icons.ts` (one comment)

## Files you must NOT touch

- Any line of code

## What to do

1. Open the code behind each line before you change it: `apps/wayland-host/src/session/x11.rs`,
   `apps/wayland-host/src/cursor.rs`, `apps/backend/src/modules/linux-apps/dbus/notifications.ts`.
2. Make the changes, then search the docs and the wiki for other lines that say the same thing. Skip a line that
   another brief has corrected by then.

## Acceptance

- In the dev container a word copied in xterm pastes into Notepad and back, and a click on a notification with a
  default action does what the page now says.
- No sentence in `docs/` says any more that X11 apps lack copy and paste or cursors, or that a click on a notification
  does nothing. The report names each sentence that was found and changed.
- The diff has no line of code in it.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
