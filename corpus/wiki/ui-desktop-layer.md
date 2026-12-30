---
summary: Rules 47 and 48 of the house UI style, split out of ui-conventions.md on 2026-11-03 with their numbers kept — an app paints outside its window only through `desktopLayer` (mounted always, pointer-events opt-in, above the icons and below every window), and a desktop object is clamped on commit, can leave the desktop without being deleted, and persists once on release; also the Start menu's layout and the command sources it shares with the palette (added 2026-11-06; rewritten 2026-11-13 for brief 88's two-pane Start and phone sheet), and the desktop icons' grid and the phone taskbar (2026-11-13), touch: tap, long press and the installable desktop (2026-12-04), the Desktop folder: icons are ~/Desktop's launchers, folders and files (2026-12-04), and the shared New submenu, Rename and Move to Trash on the desktop (2026-12-04).
updated: 2026-12-31
---

# UI conventions: painting on the desktop

Section 9 of [ui-conventions.md](ui-conventions.md), moved here when that page
passed 200 lines. The rule numbers stay as they were, so "§47" still means the
first rule below. The sticky-notes work (2026-08-05) is the worked example.

47. **An app may paint outside its window, and only through `desktopLayer`.** Set `desktopLayer` on your manifest (`contract.ts:41`, added by the sticky-notes work (2026-08-05)) and core mounts it on
    the desktop with no import of your package — the same seam as `commandSources`. `Desktop.tsx` collects the layers from `useEnabledApps()` and renders each inside one
    `pointer-events-none absolute inset-0` wrapper with `<Suspense fallback={null}>`, placed **after** the icon container and **before** `WindowContainer`. The three rules that
    follow from that, all of them load-bearing:
    - It is mounted **always**, whether or not the app's window is open. Return `null` cheaply when you have nothing to draw; do not poll, and share the app's existing
      react-query cache rather than opening a second one.
    - The wrapper is `pointer-events-none`, so the layer never eats a click meant for the wallpaper or an icon. Every interactive element inside opts back in with
      `pointer-events-auto` on itself (`sticky-notes/src/DesktopNote.tsx:97`) — including any dialog the layer renders (`DesktopNotes.tsx`).
    - It sits **above** the icon grid (which spans the whole desktop and would otherwise intercept everything) and **below** every window, so windows always win the z-order.
      Verify that by resolving a point inside an open window with `elementFromPoint`, not by eyeballing it.
48. **A desktop object needs a way back.** Anything the user can drag must be clamped inside the desktop on commit (`sticky-notes/src/noteGeometry.ts`, which keeps the clamp
    pure and tested because a note dropped off the edge cannot be recovered by any gesture) — a note dropped past the edge is
    unreachable after a reload — and is drawn through `fitToDesktop`, so a smaller screen shows it whole while the stored place is kept (2026-12-09) — and must be removable from the desktop without being destroyed. Keep the two verbs distinct and label them so: "take off the desktop (the note
    is kept)" vs. "delete". Persist a drag or resize **once on release**, never per pointer move, and use `setPointerCapture` so a fast gesture off the element does not drop
    (`sticky-notes/src/usePointerDrag.ts`).

**Widgets** (2026-12-10, [brief 143](../briefs/done/143-widgets-on-every-screen.md)). A widget added from the
desktop menu takes the first place that overlaps no other widget (`freePosition` in `widgetGeometry.ts`): rows from
the top, each row from the right margin, so the icons down the left stay clear while there is room; a desktop with no
free place staggers it. Their text sits at the 11 px floor (12 on a coarse pointer). On a touch-only screen Remove
shows at rest as a chip on the widget's corner with a 44 px target; with a mouse it shows on hover, and the desktop
menu turns a widget off either way.

## Start's layout and shared sources (2026-11-13)

Brief 72 gave Start a search box, a Pinned grid, an A-Z list and Recent;
brief 88 (2026-11-13, the owner's approval on the estate redesign board,
[decisions-themes.md](decisions-themes.md)) changed its size and arrangement:

- **Desktop widths:** 704 px wide, as tall as the screen allows above the
  taskbar (`min(740px, 100svh - 60px)`, so it fits 1366x768), covering the
  desktop icons while open. A search band on top keeps the strong ring. The
  A-Z list sits on a tinted left pane (`surface-container`, 320 px) with
  sticky Solway letter heads (`font-display text-index`), whole descriptions
  and a fade at its foot (a `mask-image`, no glass). Pinned (six raised tiles,
  three columns) and Recent (six two-line rows sharing the height) sit on the
  right. The foot band holds the account (hourglass, wordmark, `Signed in`)
  and Cover screen and Log off, bordered at 3:1; Log off hovers to
  `error-container`. Log off first asks each window with unsaved text, in the
  order of the taskbar, and closes none before the last answer (2026-12-24);
  a Cancel puts the desktop back as it was.
- **A phone (under 600 px):** a full-screen sheet above the taskbar with 18 px
  top corners that scrolls as one: search, Pinned, Recent (the path beside the
  name where both fit), then the A-Z list; the foot band stays in one row.
- **Order:** the document runs search, Pinned, Recent, the A-Z list, the foot
  band, which is the arrow keys' order and the phone's reading order; on a
  desktop CSS puts the list on the left. Entries take a 2 px ring on keyboard
  focus. Focus lands on the first entry on a coarse pointer, on the search box
  otherwise.

Pins live in the `imbatranimos:start-pins` dotfile; the defaults are Files,
Terminal, Browser, Code Editor, Notepad and Settings. Start and the command
palette read the same core sources (`shared/commands/coreSources.ts`), so a
search finds the same things in both; a search replaces both panes with its
results. Each result has an icon: a file or folder the one the desktop gives it (`entryGlyph`), a command that of the
app that declared its source, anything else a magnifier (brief 280). Under Recent a file goes on showing the app that
opens it: there it stands for "go on with it". Right-click, or Android's long-press, opens Open, Pin or Unpin and
the Linux actions. Known smell: `role=menu` holds a searchbox.

## The desktop icons and the phone taskbar (2026-11-13)

Icons keep today's order and grid (since 2026-12-04 they are the Desktop
folder's entries, below): an 80 px column, rows 96 px apart, a 40 px
resting tile and a label of up to two lines (`layoutIcons.ts`). Under the
dusk wallpaper's night sky each label sits on a chip that follows
`--k-wall-star-opacity`, so only Apricot dark draws it. On a phone rows are
88 px apart and counted from the measured height, columns stop at the
screen's width and the rest run on below, where the icon layer scrolls; no
label sits under the taskbar. The phone taskbar is 56 px with 48 px targets:
icons only, the clock always in view, and the four workspace pips folded into
one button (the number over four dots) that opens them as a menu.
Since 2026-12-20 a built-in app's icon is its own tile from the kit's icon
pack, drawn at the tile's full 40 px with the selection outside it
([decisions-themes.md](decisions-themes.md)); a glyph keeps the white tile. A Linux app's own icon fills the place too, with no tile (brief 278).

## Touch: tap, long press, install (2026-12-04)

Touch-only is `(hover: none) and (pointer: coarse)` (`isTouchOnly()` in core's
`shared/lib/touchOnly.ts`); a laptop with a touchscreen keeps the mouse
behaviour. There a tap opens a desktop icon, icons take `touch-pan-y` and do
not drag (a drag fights the grid's scroll; framer-motion would set
`touch-action: none`), and the marquee stays a mouse gesture. A long press opens
what a right-click opens, through the kit's `useLongPress`: 500 ms held within
10 px, on the desktop background, icons, task buttons, the phone workspace
button and Start's app rows (the last two lists use one instance each and read
the target). iOS never sends `contextmenu`; Android Chrome does, and whichever
arrives first opens the menu once. A menu that has just opened closes on the
finger's lift, as a press outside, so the hook eats the lift's pointer, mouse
and click events on the window until the next press. The export is additive,
so `SHARED_KIT_VERSION` stays 1, and kit apps receive it with the other
exports. Both roots use `h-dvh`, the height the browser shows as its bars
come and go. `apps/core/public/manifest.webmanifest` and three PNGs of the
hourglass on Apricot light's surface (192, 512, maskable 512) let Android
install the desktop with no browser bars; there is no service worker, and the
files are public static, like the favicon.

## The Desktop folder (2026-12-04)

The calls are in [decisions-desktop.md](decisions-desktop.md). The desktop
draws `~/Desktop` (`desktopFolder.ts`, `useDesktopFolder.ts` beside
`Desktop.tsx`), keyed by file name:

- **Order on the grid:** launchers in Start's registry order (the order the
  icons had when the desktop drew apps, so the upgrade moved nothing), then
  folders, then files, by name. Dotfiles are hidden, and so is a launcher not
  read yet, one with no `X-Imbatranim-App`, or one naming an app that isn't
  installed or is turned off.
- **Look:** a launcher has its app's icon and its `Name=`; folders and files
  use the same 40 px tile with the glyph Files' list uses for the kind.
- **Opening:** a launcher opens its app with `openApp`; a folder opens Files
  there (`navigatePath`); a file opens with `resolveOpener`'s app and
  `openPath`, or in Files at `~/Desktop` when nothing claims it.
- **Refresh:** one listing on mount, after the desktop's own writes, when the
  tab becomes visible, when a window closes, and every 15 s while the tab is
  visible and the shell isn't covered. A launcher is read again only when its
  modification time or size changes, and a listing that changed nothing sets
  no state.
- **Seeding and new apps:** one rule writes a launcher for each shown app that
  never had one, records it in the desktop store (`seeded`, `launched`) and
  skips an app a launcher already names. It runs only after the server's copy
  of the store is read and only when every launcher in the listing is read.
- **The store, version 2:** positions are keyed by the launcher's file name
  (`launcherFileName`), and the store writes its dotfile only after sign-in
  read the server's copy: zustand writes a migrated state straight back at
  import, and sign-in flushes before it reads, so a stale browser would reset
  the record of deleted launchers.
- **Start and Files:** Start's app menu has "Add to desktop", disabled while a
  launcher opens the app. Files opens a launcher's app when it names an
  installed one; any other `.desktop` file opens as text.


## New, Rename and Move to Trash (2026-12-04)

Brief 127. The desktop and Files share one **New** submenu, built in the kit
(`packages/ui/src/lib/newFileTypes.ts`), so imbatranim-apps gets it with the
next `kit:sync`:

- **Rows, in order:** Folder…; Text document (`.txt`), Markdown document
  (`.md`), Document (`.docx`), Spreadsheet (`.xlsx`), Presentation (`.pptx`),
  CAD drawing (`.dxf`), each only when `resolveOpener` answers `declared` or
  `override` for its extension; one row per file directly in `~/Templates`
  (dotfiles skipped, labelled with the name minus its extension); Empty file….
  A separator stands between the four kinds.
- **The blanks** (`newFileBlanks.ts`) load only when a row needs one: the
  `.docx` and `.xlsx` Files shipped, a 16:9 one-slide `.pptx` and an R12 ASCII
  `.dxf` with an empty `ENTITIES` section. `.txt`, `.md` and Empty file… are
  empty.
- **A row asks, then creates.** The kit's prompt opens with the default name
  and the part before the extension selected (`PromptOptions.select`, additive);
  a taken name gets " 2", " 3". The names are read again after the answer, so a
  file made meanwhile is not overwritten. A folder is made and stays closed; a
  file or a template's copy then opens in its app. Every new file is uploaded
  (`POST /files/upload`), so a binary blank goes the same way as an empty one.
- **A row opens its dialog in the same click.** The kit's `ContextMenu` gives
  focus back to what it opened from only when nothing has taken it since (a
  task after it closes, through `Menu.Popup`'s `finalFocus`), so a dialog a
  row opens keeps its field. Until brief 151 each row waited one task instead.
- **The desktop's background menu**, in GNOME's order: New, the widgets, "Open
  in Files" (at `~/Desktop`), "Change wallpaper". Its item menu: Open,
  "Rename…", "Move to", "Move to Trash", "Auto-arrange icons".
- **Rename** (F2) moves a file or folder (`POST /files/move`); for a launcher
  it rewrites `Name=` and keeps the file name, so the icon keeps its place.
- **Move to Trash** (Delete) sends the selection to the home root's Trash, as
  Files' delete does, without asking first (controller's call; the owner may
  overrule), then names what moved in a notification.
- **Grouping (2026-12-04).** Dropping icons on a folder's tile moves them into
  it (`POST /files/move`; the whole selection when the dragged icon is in it).
  The tile under the pointer takes an accent ring while the drag hovers it; a
  drop anywhere else moves the icon on the grid and pins it, as before. A name
  the folder already has stays on the desktop, and one notice says so in Files'
  wording ("Could not move “x”." or "Could not move N of M items."). "Move to"
  in the item menu lists the desktop's folders (not a selected one) and does
  the same, which is how a phone and the keyboard group icons. A moved item's
  position record is dropped. Getting an app back out goes through Files (cut,
  then paste on Desktop); dragging out of a Files window is not built.
- **F2 and Delete act on the desktop only** when the desktop had the last press
  or an icon has the focus, so Delete in a window never trashes a desktop icon.
- **Templates in Files** are offered on the home root only (controller's call;
  the owner may overrule): `~/Templates` is on that root, and a copy runs
  within one root.

## A Linux app follows a dragged edge (2026-12-27)

The tab sends its size with the next picture, then every 33 ms and when the pointer lets go; the host answers and shows
the first picture in that size at once ([brief 317](../briefs/done/317-a-linux-apps-picture-keeps-up-with-a-dragged-edge.md)).
