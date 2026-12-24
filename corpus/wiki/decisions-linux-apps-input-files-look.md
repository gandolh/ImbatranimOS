---
summary: Linux apps calls made while building briefs 45-49 (2026-11-06) - cursor images and the X11 clipboard bridge (48), a notification click via a source and an activation registry (49), the host speaks text-input-v3 itself and the phone's hidden input focuses on tap, launchers carry file types and launch takes a home-jailed file, shared-mime-info joins the image, the backend serves the Settings portal as a second bus service, the lookup of an icon in a Linux icon theme (2026-12-22), the folders and file types Files and the desktop draw from it (2026-12-24), and the icon theme GTK apps read from their toolkits' own files while Qt stays as it is (2026-12-24).
updated: 2026-12-24
---

# Decisions: Linux apps' input, files and look (2026-11-06)

Made while building briefs 45, 46 and 47; their outcomes in
`corpus/briefs/done/` have the evidence. The earlier calls are in
[decisions-linux-apps-built.md](decisions-linux-apps-built.md). Changing one
needs an explicit revisit and a `log.md` entry.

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
change. Unknown keys answer NotFound, as the real portal does.
**Why**: libadwaita apps and Firefox follow the desktop through that portal,
with no per-app theme file; the client from the 2026-11-05 call already
speaks D-Bus.
- *Consequence*: GTK3 and Qt are not covered; prefs have no per-user scope, so every session bus is told.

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

## Icons from a Linux icon theme: looked up per request, `hicolor` only for Linux apps
_2026-12-22_ — Brief 189. `linux-apps/icon-themes.ts` finds an icon in the
themes of the profile's `share/icons` and of `~/.local/share/icons`, the user's
first, as the Icon Theme Specification does: the theme with every name asked,
then its parents. The desktop names the theme in each request and the backend
keeps no choice. The rules a caller sees:
- A name the theme and its parents lack is a 404 (owner). The lookup for our
  own apps and for file types never reads `hicolor`; a Linux app gets the
  theme's icon, else the one it has without a theme.
- An app's icon is asked for at 128 px: the desktop scales it down, and a theme
  of PNGs stays sharp on a phone's screen. A file type's or folder's names its
  `size` (16, 24, 32, 48 or 128; anything else is a 400).
- `kind=file` tries every name in the theme's `MimeTypes` and `Places` folders
  before its others. Without it `application-pdf` is an app's icon in both
  themes, whose app folders come first.
- An icon's real path has to be in the store or in the user's icon folder. The
  check runs again on the open file (`/proc/self/fd`), so a link swapped in
  between serves nothing. `~/.local/share/icons` itself may not be a link.
- An answer about the store is kept until its theme's store path changes; one
  about the user's folder for five seconds, the specification's rule.
Rejected: a listing of each theme (WhiteSur has 44,620 files and links).
**Why**: a theme is someone else's files, and this desktop can be reached from
the internet.
- *Consequence*: the Fluent and WhiteSur packages both carry
  `hicolor/index.theme`, so `nix profile add` refuses the second one unless it
  gets another `--priority`.

## Files and the desktop draw folders and file types from the icon theme
_2026-12-24_ — Brief 193. The kit's `fileIconNames` is the one table of names:
the exact type, then the general one. `system.appearance.fileIconUrl?` (kit
1.10.0) turns them into an address, null under our own set, and the kit's
`ThemeIcon` draws it. The app icons go through the same `ThemeIcon`: one hidden
image asks for an address, the others wait, and a 404 is not asked for again
until the set changes.
- Our own set keeps the line icons, and so does a name the theme lacks.
- Up to 20 px the page asks for the 16 px drawing. At 24 both themes have a line
  folder but only full-colour files, and a phone's list draws at 20.
- WebP asks for the general image name only: both themes draw `image-webp` at
  large sizes alone.
- In both themes the folders drawn for 16, 22 and 24 px are dark in `-light` and
  light in `-dark`, so they follow the mode. From 32 px up the folders are the
  same files, and the file types are the same at every size.
- A picture on a selected row keeps the list's own ground under it. On the
  accents alone about half of the small drawings were under 2:1 in light.
**Why**: a theme's drawings have colours of their own, and a list has to stay
one style.
- *Consequence*: a folder at the top of a root called Desktop, Documents,
  Downloads, Music, Pictures or Videos gets the theme's sign for it.

## GTK apps read the desktop's icon theme from their toolkits' own files; Qt stays as it is
_2026-12-24_ — Brief 192. The backend names the desktop's icon theme in three files of the user's config folder, at
start and at every change of the look, the mode or the icon choice (`linux-apps/toolkit-icons.ts`, called from
`session-bus.service.ts`):
- `glib-2.0/settings/keyfile`, `icon-theme` under `[org/gnome/desktop/interface]`, for GTK 3. Linux apps get
  `GSETTINGS_BACKEND=keyfile` from `terminalEnv`, so from Start and from a Terminal.
- `gtk-3.0/settings.ini`, for a GTK 3 build without schemas, and `gtk-4.0/settings.ini`: `gtk-icon-theme-name` under
  `[Settings]`. GTK 4 obeys its `settings.ini` and not the keyfile (tried with the two naming different sets).

The rules:
- **One key is written in each file.** Every other line stays, comments too, byte for byte. A file is written beside
  itself and renamed, a link is followed, and a file that names the theme already is left alone.
- **GTK 3's two files always name the light variant.** A GTK 3 window stays light when the desktop is dark, and
  Fluent's dark variant draws its small icons light: Mousepad's toolbar was blank in the first captures. GTK 4's file
  follows the mode, as libadwaita's windows do.
- **The variable moves all of an app's GSettings to the keyfile, and none is hidden by it.** Tried first with Mousepad
  0.7.0 on GTK 3.24.52: "show hidden files" in its file dialog was gone when the app closed. The app loads the dconf
  module, the image has no dconf service, and the home never got a `dconf` folder. With the variable the setting is
  kept, in the keyfile, and it was still there after every change of theme in the walk. A home whose config folder has
  `dconf/user` gets no variable, and a `GSETTINGS_BACKEND` the backend was started with stays.
- The files are written only where Linux apps exist (`NIX_STATE_HOME` is set).
- A running GTK 3 app follows a change at once: GLib watches the keyfile. A running GTK 4 app keeps what it read when
  it started.
- Our own themes hold app icons only. A GTK app's toolbar and file dialog draw from Adwaita as before, where GTK looks
  after the named theme. No icon went missing in the captures, with our set or with Fluent, in light or dark.

**Qt stays as it is** (planner's rule: only if nothing but icons changes). Tried with FeatherPad 1.6.4 on Qt 6.12.1.
`XDG_CURRENT_DESKTOP=KDE` with `kdeglobals` `[Icons] Theme=` changed nothing: Qt's KDE theme also wants
`KDE_SESSION_VERSION`. With all three the file dialog, its buttons and the save prompt drew Fluent's icons, and the
selection in menus and lists went from Qt's light blue to navy: the KDE theme takes its colours from `kdeglobals` and
has an old palette for a file without them. The same file would set the button layout, icons on buttons, single click,
the toolbar style and the wheel's lines. Fonts, the shortcuts shown in menus, the button order of the save prompt and
single click came out the same.
- *Rejected*: the dark variant for GTK 3 in dark mode (light icons on a light toolbar); a KDE session for Qt (it
  changes colours).
- *Consequence*: Qt apps keep Qt's own icons. What else is left is in [the
  todo](../todos/what-linux-apps-icons-left-open.md).
