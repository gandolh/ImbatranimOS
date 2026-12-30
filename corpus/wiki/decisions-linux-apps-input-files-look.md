---
summary: Linux apps calls made while building briefs 45-49 (2026-11-06) - cursor images and the X11 clipboard bridge (48), a notification click via a source and an activation registry (49), the host speaks text-input-v3 itself and the phone's hidden input focuses on tap, and it puts an accent and a letter together for a field that is on (2026-12-28, brief 306), launchers carry file types and launch takes a home-jailed file, shared-mime-info joins the image, the backend serves the Settings portal as a second bus service and the FileChooser portal beside it, with the table of who uses our file dialog (2026-12-26, brief 226), a save asks before it replaces any file its name points at (brief 288), and the fonts file answers the names apps ask for (2026-12-24, brief 242). The icon calls are in decisions-linux-apps-icons.md.
updated: 2026-12-30
---

# Decisions: Linux apps' input, files and look (2026-11-06)

Made while building briefs 45, 46 and 47; their outcomes in
`corpus/briefs/done/` have the evidence. The earlier calls are in
[decisions-linux-apps-built.md](decisions-linux-apps-built.md), and the ones on
icons moved to [decisions-linux-apps-icons.md](decisions-linux-apps-icons.md).
Changing one needs an explicit revisit and a `log.md` entry.

## The host speaks text-input-v3 itself; touch only, focus on tap
_2026-11-06_ — Brief 45 gives the phone's keyboard a way into a Linux app.
The Wayland host handles `zwp_text_input_v3` in its own `session/text_input.rs`
and sends the tab a `text_input` frame (protocol 8); the tab keeps a hidden
input that Android's keyboard types into and sends `text_edit` back. It is for
touch only: a hardware key with a physical code still goes as a key. The hidden
input takes focus on a tap and releases after 1 s ("on-tap", the default);
`localStorage` `imbatranim.linuxTouchFocus = 'after-enable'` waits for the app
to enable a field instead.
Rejected: smithay's text-input relay (it needs an input-method-v2 client, and
nothing here is one).
**Why**: Android raises its keyboard only for an editable element, and a tap
that waits for the app can be too late for the browser's gesture rule, so
"on-tap" is the default until the owner's phone says which works (open).

## The host puts an accent and a letter together, for a field that is on
_2026-12-28_ — With the Romanian layout, AltGr and 9 and then `e` gave `e` in GNOME Text Editor (brief 306). GTK 4's
Wayland input method leaves dead keys to the display once the display offers text-input, and the host offers it to
every app, for the phone's keyboard. So while an app has a text field on, the host keeps both keys
(`session/compose.rs`) and sends the letter as `commit_string`. An app with no field on, and every X11 app, gets its
keys as before and puts them together itself. The table is a file in the host: the 661 two-key sequences of libX11's
`en_US.UTF-8` table that start with one of the layout's twelve accents. The image has libxkbcommon and not libX11's
tables, and a package for one file isn't worth it.
Rejected: text-input only for a tab on a touch screen (a desktop started on a laptop goes on on a phone, and GTK picks
its input method once, at its start), and telling GTK 4 to use its `simple` input method (it would no longer hear the
phone's keyboard).

## Linux apps open files: launchers carry types, launch takes a home-jailed file
_2026-11-06_ — Brief 46. A launcher lists the file types it opens, from the
desktop entry's `MimeType` and the profile's `share/mime/globs2`, only when
its Exec takes a file; the backend matches. `launch` accepts a path under the
home, resolved with `realpath`, and every refusal is the same 404. An
uninstalled saved default falls back; a Linux app never opens on a
double-click by itself.
**Why**: Open with offers only what can open the file, and a launch that takes
a path must not become a way to read outside the home.
- *Consequence*: a root `notes` outside the home, or `FILES_ROOT=/`, is refused (it fails closed).

## `shared-mime-info` is in the image
_2026-11-06_ — Owner's call on brief 46: Alpine's `shared-mime-info` joins the
image (prod and dev stages) as the file-type list, because LibreOffice's Nix
install brings no `share/mime/globs2`, and the launchers' `opens` needs one.
Rejected: installing it into the Nix profile (it would be one more thing the
clean-up or an Update could remove), and a manual step.
**Why**: the file-type list is infrastructure like the session bus, small and
needed before any app is installed.

## A second bus service: the Settings portal
_2026-11-06_ — Brief 47. Beside Notifications, the backend answers
`org.freedesktop.portal.Desktop` on each session bus (`linux-apps/dbus/settings.ts`),
serving only `org.freedesktop.appearance`: `color-scheme` and `accent-color`
(the current mode's strong colour), emitting `SettingChanged` when prefs
change. Unknown keys answer NotFound, as the real portal does. Since 2026-12-26
it answers GTK 4's own settings too ([brief 271](../briefs/done/271-an-open-gtk-4-app-follows-a-new-icon-set.md))
and opens the desktop's file dialog ([brief 226](../briefs/done/226-linux-apps-use-the-desktops-file-dialog.md)).
**Why**: libadwaita apps and Firefox follow the desktop through that portal,
with no per-app theme file; the client from the 2026-11-05 call already
speaks D-Bus.
- *Consequence*: GTK3 and Qt are not covered; prefs have no per-user scope, so every session bus is told.

## Linux apps ask for files in the desktop's own dialog
_2026-12-26_ — Brief 226. The backend answers the FileChooser portal (`linux-apps/dbus/file-chooser.ts`) on the name and
the connection of the Settings portal; the tab shows `FilePicker`, and the app gets a `file://` address in the home.

| App | Whose dialog | How it was seen (2026-12-26, dev container) |
|---|---|---|
| Firefox 162 (GTK 3) | ours, by `widget.use-xdg-desktop-portal.file-picker` = 1 in `firefox-policies.json` | uploads and Save Page As at 1280x800 and 390x844 |
| Text Editor 51.0 (GTK 4) | ours, by itself | Open and Save as; `OpenFile` and `SaveFile` on the bus |
| Mousepad 0.7.0 (GTK 3) | its own | a window of its own, nothing on the bus |
| GIMP 3.2.8 (GTK 3) | its own | the same |
| LibreOffice Writer 26.8 (GTK 3) | its own | the same |

- **`GTK_USE_PORTAL=1` isn't set, so GTK 3 apps keep their dialog.** With it GTK 3 takes its settings from the portal
  too: from the same home, Mousepad's font got smaller in the whole window and its title bar gained two buttons, in light
  and in dark, with no dialog open. It didn't bring Mousepad our dialog either, because GTK 3 asks the portal only for an
  app that uses `GtkFileChooserNative`. Answering GTK 3's keys as well was not tried.
- **Where a request waits**: in the backend, in the session's `FileChooserServer`, at most ten minutes, one for each app
  and five in all. When the tab's socket closes, a reload included, `tabLeft` tells each app "cancelled" at once; the
  time the desktop is kept doesn't count. A desktop that outlives its tab does the same.
- **Every answer carries `uris`, the cancelled ones too, and goes to the app alone.** GTK 3 and GTK 4 read `uris` without
  a look at the code, so an answer without it can crash them, and they hear only what is addressed to them.
- **The path goes through the Files routes' own check** (`resolveSafe`), so no link leads out of the home. A file chosen
  under Notes counts where it lies in the home. A save makes the folder that is typed, as our own apps' saves do.
- **File types become extensions**, from the globs and from `shared-mime-info`; a type we can't put in extensions shows
  every file. The app's first type, or the one it names, is the filter; there is no choice between several, and the
  app's own extra choices (an encoding) aren't shown.
- **It is modal for the whole desktop**, as our own apps' file dialogs are. The host has no xdg-foreign, so an app can't
  say which of its windows asks.
- **Several files**: the picker takes Files' selection rules, which moved to the kit (`packages/ui`, `selectionModel`).
  On a touch screen a tap opens and a held finger chooses, as in Files.
- **A save asks for every file its name points at** (brief 288, _2026-12-26_), because an app takes the dialog's answer as
  the person's yes. At Save the picker reads the folder the typed name points into, once, by the call that lists a folder.
  A 404 means no file is there; any other failure saves nothing and shows "Could not read that folder." In another folder
  than the one shown the question names the path as typed. A typed folder opens, and the name is emptied. A later Save,
  name or place takes back a save that still waits for its look, so a second press never answers another app's request.
- **`..` in a typed name goes to the server as it is**, in the look and in the save. The server follows it inside the home
  and refuses it only where it leads out, so the picker asks for `../draft.txt` too. At the end of a name it opens the
  folder above, worked out by the names, and the top stays the top (brief 336, _2026-12-30_).
- **A typed name that ends in a slash is a folder, never a file** (brief 302, _2026-12-28_). When it isn't there, nothing is
  saved or asked, and a line above the name field says which one is missing.
**Why**: a file window streamed as pictures is small on a phone and unlike Files, and the desktop had the dialog already.

## Cursor images: a PNG and a hotspot on the existing message
_2026-11-06_ — Brief 48. A cursor surface goes to the tab as a small PNG with
its hotspot and scale, inside the existing `cursor` message (protocol 9), not a
new message. Over 128 px falls back to `default`. It is sent only when it
changes, kept per session so a reload's resync resends it, and the tab shows it
as `url(...)` with `image-set` at 2x.
**Why**: every X11 app and GTK 3 apps that draw their own cursors set a surface,
so names alone showed xterm's I-beam as an arrow; one message keeps the tab's
cursor handling in one place.
- *Consequence*: a scale above 2 clamps to 2; animated cursors resend the PNG
  per commit with no rate limit; X areas with no cursor show X's `left_ptr`.

## The X11 clipboard bridge: CLIPBOARD text only, the host waits for the owner
_2026-11-06_ — Brief 48. X11 CLIPBOARD text and the session's selection copy
both ways, as plain text like brief 41. PRIMARY stays in X; images and rich
text stay out. The host's selection has two kinds (the tab's text, an X11 source),
and after offering the tab's text it does a round trip to X so the CLIPBOARD
owner is confirmed before any paste. The owner's walk accepted the paste limit
below.
**Why**: smithay's `new_selection` only queues the ownership request; without the
wait, xterm pasted stale or empty text. PRIMARY would make every selection a
clipboard change.
- *Consequence*: if the X11 app that copied quits, a Wayland paste gets nothing
  (as in Wayland); a clipboard manager re-owning CLIPBOARD adds one hop. A paste
  over 64 KiB into xterm stalled (smithay's INCR watched top-level windows only),
  accepted on 2026-11-06 and fixed on 2026-11-09 by a vendored smithay patch
  ([brief 83](../briefs/done/83-x11-pastes-over-64-kib-reach-child-windows.md)).
- *Revisited 2026-11-09 (owner, grill on the xterm Shift+Insert todo)*:
  PRIMARY gets bridged inside the session and in from the desktop, never out.
  The session's X11 and Wayland apps share one PRIMARY (as on GNOME and KDE),
  and text the tab hands over for a paste fills PRIMARY as well as CLIPBOARD
  (TigerVNC's `SetPrimary`), so xterm's Shift+Insert pastes a desktop copy. A
  highlight in a Linux app never reaches the desktop clipboard; only an
  explicit copy does. That keeps the reason above: a selection still isn't a
  clipboard change. Middle click reads no clipboard, because a read would put
  a permission check (a Paste prompt in Firefox) before every middle click,
  link and tab clicks included. Rejected: pushing highlights to the desktop
  clipboard (Xvnc's `SendPrimary`, PuTTY), which clobbers a copy whenever text
  is selected just to read it; shipping xterm with a Shift+Insert resource,
  which fixes one app. Built and walked on 2026-11-09 (`5a9211c`,
  [brief 84](../briefs/done/84-linux-apps-share-the-primary-selection.md)):
  the host offers the primary selection protocol, its window manager answers
  `PRIMARY` like `CLIPBOARD`, and each holds its own host selection, so a
  highlight replaces `PRIMARY` only.

## A notification click: a `source` and an activation registry, `default` only
_2026-11-06_ — Brief 49. A notification can carry `source` (a Linux app's id),
and a small activation registry in the shared notification code runs the click
for it; use this pattern for any click that isn't "open appId". Only the
`default` action is wired, with no action buttons. The tab raises the window
by matching the bus `app_name` (lowercased) to `linux:<id>`, and only when
exactly one such window exists.
**Why**: the click lived in the shared `ToastHost` and store, so the Linux
path hooks in there rather than forking the toast. Buttons ("Reply",
"Snooze") would break the desktop-like look; `app_name` is all the bus gives.
- *Consequence*: an `app_name` that isn't the app id raises nothing, and an app
  can name another's window (the user's own click); stale history rows with a
  `source` look clickable and do nothing; the toast's × doesn't signal the app.

## The fonts file answers the names apps ask for, and any other name ends at DejaVu Sans
_2026-12-24_ — Brief 242. `infrastructure/nix/fonts-conf.sh` prints the file `FONTCONFIG_FILE` names, and
`setup-image.sh` writes it into the image. Until then it knew `sans-serif`, `serif` and `monospace` only. With no family
to match, fontconfig goes by weight, and the one face in the image whose weight is Regular is DejaVu Math TeX Gyre, a
serif for formulas (DejaVu Sans is Book). So every menu and file list was in it, and bold text was not.

What the toolkits ask for (`FC_DEBUG=5` on one start of each app; the block `FcConfigSubstitute(Pattern)` is the request
before any rule):

| App | Asks for | Got before | Gets now |
|---|---|---|---|
| Mousepad 0.7.0, GTK 3.24.52 | `Adwaita Sans`, `Adwaita Mono` for its text | the maths face for both | DejaVu Sans, DejaVu Sans Mono |
| Text Editor 51.0, GTK 4.24.1 | `Sans`, `Monospace`, `Adwaita Mono` | the maths face, DejaVu Sans Mono for `Monospace` | DejaVu Sans, DejaVu Sans Mono |
| FeatherPad 1.6.4, Qt 6.12.1 | `Sans Serif`, `Monospace` | the maths face, DejaVu Sans Mono | DejaVu Sans, DejaVu Sans Mono |

- **Each name is an alias with a weak binding** (`prefer`, no `binding`), as the first three were. A font the person
  installs under one of the names (`Cantarell`, `Adwaita Sans`) still wins; `binding="same"` would put DejaVu before it.
- **The last rule appends DejaVu Sans to every request.** It comes after every family the app or a rule named.
- **The rules do nothing for emoji, and need not.** GTK and Qt ask for `emoji` when a text has one. With Noto Color
  Emoji installed the three apps drew the same emoji with the old file, the new one, and one with a rule for `emoji`.
- **The check is `infrastructure/check-fonts.sh`.** It asks `fc-match`, so it runs in the dev container (the command is
  in `infrastructure/README.md`); elsewhere it says that nothing was checked and fails. No task of the gate runs it. It
  asks for each name alone and with another name behind it: alone, the last rule hides a missing alias.
- *Rejected*: a different font for Linux apps (a question of looks, not asked here); taking the maths face out of the
  image (it answers to its own name, and an unknown name would still go by weight).
**Why**: an app names its font by its toolkit's default, and a name nobody answers is drawn in whichever face has the
weight asked for.
