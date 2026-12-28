---
summary: How Linux icon themes are used (briefs 189, 192, 193, 271 and 281, 2026-12-22 to 2026-12-26) - the backend's lookup of an icon in a theme and `hicolor` only for Linux apps, the folders and file types Files and the desktop draw from the theme, the icon theme GTK 3 apps read from their toolkit's own files, every setting that GTK 4 apps take from our Settings portal, and why Qt stays as it is.
updated: 2026-12-28
---

# Decisions: Linux icon themes, in the desktop and in Linux apps

Moved out of [decisions-linux-apps-input-files-look.md](decisions-linux-apps-input-files-look.md) on 2026-12-24, word for
word. Which sets Settings offers is in [decisions-app-icons.md](decisions-app-icons.md). Changing a call needs an
explicit revisit and a `log.md` entry.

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
until the set changes. An image can't say why it failed, so a plain request asks
once; what is no 404 is a lost connection, and one timer asks for all of those
again, after 5 s and then at doubled steps up to a minute (brief 269, 2026-12-26).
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
- The folder tree, the Trash and the file dialogs follow the set too since 2026-12-26 (brief 281, approved with [its
  drawing](../../design/281-files-tree-dialogs-and-trash-follow-the-icon-set/README.md)), at 16 px. An open folder in
  the tree keeps its own closed picture, so Documents and Downloads keep their sign, and the arrow says what is open.
  Rejected there: the theme's own open folder, and the list's ground under the picture on the selected row, a white
  square in a tree of dark line folders. The drive at the top of the tree and "nothing here" stay our line drawings.
  The dialogs live in the shell and can't import from Files, so they draw through the kit's `ThemeIcon` themselves.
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
- **The keyfile also names a title bar's three buttons,** as a GTK 4 app has them: `button-layout='menu:minimize,maximize,close'`
  under `[org/gnome/desktop/wm/preferences]`, only where the home names no layout of its own (brief 312, 2026-12-28, with
  [its drawing](../../design/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons/README.md)). GNOME's default is Close alone.
- **No other key is written.** Every other line stays, comments too, byte for byte. A file is written beside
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
- A running GTK 3 app follows a change at once: GLib watches the keyfile. A running GTK 4 app follows since brief 271,
  through the Settings portal ([below](#gtk-4-takes-every-setting-from-our-settings-portal)). Outside a desktop session it
  still reads its file, as it starts.
- Our own themes hold app icons only. A GTK app's toolbar and file dialog draw from Adwaita as before, where GTK looks
  after the named theme. No icon went missing in the captures, with our set or with Fluent, in light or dark.

**Qt stays as it is** (planner's rule: only if nothing but icons changes). Tried with FeatherPad 1.6.4 on Qt 6.12.1.
`XDG_CURRENT_DESKTOP=KDE` with `kdeglobals` `[Icons] Theme=` changed nothing: Qt's KDE theme also wants
`KDE_SESSION_VERSION`. With all three the file dialog, its buttons and the save prompt drew Fluent's icons, and the
selection in menus and lists went from Qt's light blue to navy: the KDE theme takes its colours from `kdeglobals` and
has an old palette for a file without them. The same file would set the button layout, icons on buttons, single click,
the toolbar style and the wheel's lines. Fonts, the shortcuts shown in menus, the button order of the save prompt and
single click came out the same.
- *Limit*: a GTK 3 app that paints itself dark gets the light theme's dark icons on its dark ground, because GTK 3 has
  one theme name for all its apps (`toolkitIconThemes`).
- *Rejected*: the dark variant for GTK 3 in dark mode (light icons on a light toolbar); a KDE session for Qt (it
  changes colours).
- *Consequence*: Qt apps keep Qt's own icons. What else is left is in [the
  todo](../todos/what-linux-apps-icons-left-open.md).

## GTK 4 takes every setting from our Settings portal
_2026-12-26_ — Brief 271, with [its drawing](../../design/271-an-open-gtk-4-app-follows-a-new-icon-set/README.md). An
open GTK 4 app shows a new icon set, and a plain one (no libadwaita) the desktop's mode, within two seconds. A plain
one was light on a dark desktop before, with the dark variant's pale icons on it; the owner said yes to its dark window.
- **The bus lists our portal as a service it can start.** GTK 4 asks a portal only then (`gdk/gdk.c`, 449 to 492). The
  backend writes `dbus-1/services/org.freedesktop.portal.Desktop.service` into the runtime folder before it starts a
  session's bus. The command in it is `/bin/false`, because the backend owns the name itself: an app that asks too early
  gets an error at once and reads its own file.
- **Every key is answered,** the whole table of `gdk/wayland/gdksettings-wayland.c` in GTK 4.24.1 (lines 269 to 315).
  With the portal there, GTK 4 reads nothing else, and a key it lacks gets GNOME's default: larger text, the close button
  alone. The names are in `linux-apps/dbus/gtk4-settings.ts`: 17 in `org.gnome.desktop.interface`, 21 in nine other
  groups of GNOME's, and four in `org.freedesktop.appearance`.
- **A value is what the app would have used without the portal:** the line of `gtk-4.0/settings.ini`, else GTK 4's own.
  The file is read at each question, by GLib's rules: the last line of a key counts, one line that is no entry spoils the
  file, and a number out of GTK's range is left out. The portal never writes it.
- **The desktop decides four:** the mode, the accent, the contrast and the icon theme. Only these are signalled, and a line
  for them in the file no longer counts in a session. Libadwaita and Firefox read the first three from the same answer.
- **A portal can't say "not set".** So ten lines of `gtk4-query-settings` differ from a session without it, in light mode
  too: the four of the font smoothing, the resolution, the cursor theme's name, the input method, the mode, the contrast
  and the accent. The first seven change nothing: with `gtk-font-rendering` on automatic GTK 4 doesn't use the smoothing
  (`gtk/gtkwidget.c`, 6795 to 6830), 98304 is the 96 dpi it takes when none is set (`gtk/gtkcssinitialvalue.c`, 49 to 60),
  on Wayland it uses the cursor's size and not the theme's name (`gdk/wayland/gdkdisplay-wayland.c`, 1144 to 1151), and an
  empty input method is passed over (`gtk/gtkimmodule.c`). The last three are the desktop's look: a plain app whose own
  style asks for `accent_color` now gets the desktop's.
- *Limit*: with `gtk-font-rendering=manual` and no hint style of its own, a GTK 4 app hints slightly, and no longer as
  fontconfig says.
- *Trap in a comparison*: GTK 4 saves one size of the file dialog for all its apps, and the desktop opens a window where it
  was last closed. Two walks on one home differ by a pixel without any change of code. Start each from the same home.
- *What brief 226 has to keep*, which answers on the same name: the service file, every key here, and the signal. With
  `GTK_USE_PORTAL=1` a GTK 3 app would take these settings from the portal as well, the dark variant of the icons among
  them, and GTK 3's window stays light. Brief 226 tried it on 2026-12-26: the font and the title bar changed, so it isn't set.
- *Rejected*: the icon theme alone (it moves fonts and title bars); a fixed theme name whose `Inherits` line changes (an
  open app doesn't look again); a watch on the file.

## Qt apps don't take GTK's platform theme either
_2026-12-25_ — Brief 283, the owner's no to the drawing. `QT_QPA_PLATFORMTHEME=gtk3` was tried with FeatherPad and
FocusWriter:
- Under Fluent some buttons take Fluent's icons. With our own set nothing of ours showed, only the side effects.
- The file dialog becomes GTK's: 1176 x 806 on a screen of 1280 x 800, light on a dark desktop, and with GTK's
  built-in icons unless `GDK_PIXBUF_MODULE_FILE` names an SVG loader too. It writes `glib-2.0/settings/keyfile` in the
  home.
- The menus' text is larger, the save question's buttons change their order, and FocusWriter's Reload goes from F5 to
  Ctrl+R.
- Each app takes 20 to 40 MB more memory.
- *Rejected* with it: a KDE session with a file of our colours (one more file in the home with every colour in it).
