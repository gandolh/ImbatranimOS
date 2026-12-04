# Brief 126: The desktop shows the Desktop folder, and its app icons are launcher files in it

**Depends on:** brief 125 (both change the desktop icon).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: it changes what the desktop is made of, migrates the owner's icons and teaches Files a file kind.

Filed 2026-12-02. This is the first of three desktop briefs: this one makes folders and files possible on the desktop,
127 adds New folder and New file, and 128 drags icons into a folder.

## Context

The owner, 2026-12-02: "Also could you investigate the functionalities to create directories on desktop and group the
existing apps on desktop in directories."

What the code does today:

- **The desktop draws apps, not files.**
  [Desktop.tsx](../../../apps/core/src/shared/components/desktop/Desktop.tsx) draws one icon for every enabled app
  except Settings (`useEnabledApps()`). Nothing reads a folder.
- **Positions live in a dotfile, keyed by app id.**
  [desktopStore.ts](../../../apps/core/src/shared/store/desktopStore.ts) keeps them in the `desktop-storage` dotfile,
  with a `pinned` flag per icon. [retiredApps.ts](../../../apps/core/src/shared/store/retiredApps.ts) moves a retired
  built-in's position to its successor.
- **Every kind of app is in the registry under an id.** Built-ins use theirs (`notepad`), marketplace apps theirs, and
  Linux apps use `linux:<desktop file id>` ([launchers.tsx](../../../apps/core/src/modules/linux-windows/launchers.tsx)).
- **The files routes cover everything this needs.** On the `home` root, `apps/backend/src/modules/files/` can list,
  stat, read, write, make a directory, move, copy and delete. There is no file watch: the 2026-08-07 backlog's item 135,
  live-folders-fs-watch, was never built.
- **This was proposed before.** The same backlog's item 134, desktop-files-layer, proposed "~/Desktop becomes a real
  folder rendered as icons", and it was never built ([backlog-2026-08-07.md](../../wiki/backlog-2026-08-07.md)).
- **Files treats a desktop entry as text.**
  [associations.ts](../../../apps/core/src/shared/registry/associations.ts) lists `desktop` among its text-like
  extensions, so Files opens a `.desktop` file in a text editor.

## Decisions

All settled. None of them is open.

- **The desktop is `~/Desktop`,** the home root's `Desktop` folder, which is XDG's default desktop directory. The
  desktop creates it when it is missing and shows everything in it except dotfiles: folders, files and launchers. GNOME,
  KDE and Xfce work this way.
- **A launcher is a freedesktop desktop entry,** named after the app id with `:` turned into `-` (`notepad.desktop`,
  `linux-firefox.desktop`):

  ```ini
  [Desktop Entry]
  Type=Application
  Name=Notepad
  X-Imbatranim-App=notepad
  ```

  The spec keeps `X-` keys for vendors. `X-Imbatranim-App` names the app id.
- **The desktop never runs an `Exec=` line, from any file.** It opens the app a launcher names through `openApp`, so a
  file someone drops in `~/Desktop` can't start a program.
- **The desktop hides a launcher it can't open.** That is a launcher with no `X-Imbatranim-App`, or one naming an app
  that isn't installed or is turned off. It stays in the folder, where Files shows it, and comes back with its app, as a
  turned-off app leaves the desktop today. A launcher naming a retired built-in opens that app's successor
  (`RETIRED_APP_IDS` in `retiredApps.ts`).
- **A launcher's label is its `Name=`, and its icon is the icon of the app it names.**
- **The desktop seeds `~/Desktop` once per machine.** Every app it shows today (the enabled apps minus Settings) gets a
  launcher at its current position, so nothing disappears on the upgrade. A flag in the desktop store records that the
  seeding ran. Settings stays off the desktop, as today.
- **Controller's call (owner may overrule): a new app gets a launcher once.** That covers a marketplace install, a new
  Linux app, or a built-in added in a later version. Until now every app has appeared on the desktop, and Windows
  installers add a shortcut too. The store remembers which ids have had a launcher, so one the owner deletes stays
  deleted. Alternative: GNOME's way, where an install adds nothing and the owner uses Start's "Add to desktop".
- **Start's app menu gains "Add to desktop".** The menu today holds Open, Pin and Unpin. The new row writes a launcher,
  and it is disabled when the app already has one on the desktop.
- **Opening a desktop item:**
  - A launcher opens its app.
  - A file opens with its app, the way Start's Recent opens one: `resolveOpener`, then `openApp` with `openPath`.
  - A folder opens in Files at that folder, with `openApp("file-manager", { navigatePath, root: "home" })`, as the
    palette's file results do. Controller's call (owner may overrule): this is what every desktop does. Alternative: a
    folder opens as a grid of its icons over the desktop, like an Android home-screen folder or KDE's folder popup.
- **Positions are keyed by file name.** The desktop store goes to version 2, and the migration renames each key `<id>`
  to the launcher's file name, keeping `pinned`. A renamed item loses its position, as on GNOME, and the layout puts it
  back on the grid. `retiredApps.ts` follows the new keys.
- **The desktop refreshes without a file watch.** It lists `~/Desktop`:
  - when it mounts;
  - after each change it makes itself;
  - when the tab becomes visible again;
  - when a window closes;
  - every 5 s while the tab is visible.

  Each listing is one small directory read, and a listing that hasn't changed renders nothing. The bar comes from
  round 2 of the performance sweep ([research-performance-sweep-1.md](../../wiki/research-performance-sweep-1.md)),
  where the empty desktop at rest used 0.12% of a core with 11 React commits and 3 requests in 60 s. Measured the same
  way, the desktop at rest stays at or under 0.15% of a core, still makes 11 commits, and makes at most 15 requests. If
  it misses, the poll goes to 15 s and the outcome says so. A watch capability (backlog item 135) would replace the
  poll, and it is not part of this brief.
- **Files and folders draw like app icons.** They use the same 40 px tile, with the glyph Files' list uses for that kind
  of file (`apps/add-ons/file-manager/src/lib/entryPresentation.tsx`).
- **Files opens launchers.** When a `.desktop` file names an installed app in `X-Imbatranim-App`, opening it in Files
  opens that app: Files reads the file and calls `system.intents.openApp`. "Open with…" still offers the text editors,
  and any other `.desktop` file opens as text, as today. Without this, a folder of grouped apps would open as a list of
  text files.
- **No backend change.** The existing files routes on the `home` root do all of it.
- **The decisions get a page of their own.** `decisions-estate-era.md` is at the page-size limit, so the "desktop is
  `~/Desktop`" decision goes on a new page, `wiki/decisions-desktop.md`. The terms *launcher* and *Desktop folder* go
  in [glossary.md](../../wiki/glossary.md), or in a new `glossary-desktop.md` if that page would pass 200 body lines,
  as [glossary-themes.md](../../wiki/glossary-themes.md) did.

## Files you OWN

- [Desktop.tsx](../../../apps/core/src/shared/components/desktop/Desktop.tsx), [DesktopIcon.tsx](../../../apps/core/src/shared/components/desktop/DesktopIcon.tsx),
  [DesktopContextMenu.tsx](../../../apps/core/src/shared/components/desktop/DesktopContextMenu.tsx), [layoutIcons.ts](../../../apps/core/src/shared/components/desktop/layoutIcons.ts)
- `apps/core/src/shared/components/desktop/desktopFolder.ts` (new: list, read and write a launcher, seed) and its tests
- [desktopStore.ts](../../../apps/core/src/shared/store/desktopStore.ts), [retiredApps.ts](../../../apps/core/src/shared/store/retiredApps.ts) (the position move only)
- [StartMenu.tsx](../../../apps/core/src/shared/components/taskbar/StartMenu.tsx) (the "Add to desktop" row only)
- File Manager: its open handler, for `.desktop` launchers, and that handler's tests
- Corpus: `wiki/decisions-desktop.md` (new), [glossary.md](../../wiki/glossary.md) or `glossary-desktop.md`,
  [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [status.md](../../wiki/status.md), [log.md](../../log.md)

## Files you must NOT touch

- `apps/backend/`, the Wayland host, the window store, other repos.

## Steps

1. Before shots of the desktop with today's icons: 1280x800 Apricot light and 390x844 Apricot dark, in the reused dev
   container.
2. `desktopFolder.ts`, with unit tests:
   - read and write a launcher: `Name`, `X-Imbatranim-App`, comments, other groups and a missing key;
   - list the folder;
   - seed once, so a second run writes nothing;
   - give a new app a launcher once;
   - hide a launcher it can't open.
3. The store's version 2 migration, with tests that move today's keys and keep the pins.
4. The desktop draws the folder's entries and opens each kind as decided, refreshing as decided.
5. "Add to desktop" in Start's app menu.
6. Files opens a launcher's app, with a test.
7. Walk in the dev container. First, on today's build, drag two icons to new places so they are pinned, and note
   where every icon sits. Then sync this brief's source in and sign in again. Check that:
   - `~/Desktop` holds one launcher per app the desktop showed before, the two pinned icons stay where they were put,
     and every other icon is where it was;
   - `mkdir ~/Desktop/Games` and `touch ~/Desktop/notes.txt` in the Terminal show up on the desktop within 5 s;
   - a launcher, a folder and a text file each open as decided;
   - turning an app off in Settings takes its icon away, and turning it back on returns it;
   - a launcher deleted in Files is gone and doesn't come back after a reload.

   Then `cat` a launcher and read it.
8. After shots, the same two.

## Acceptance

- [ ] After the upgrade the desktop shows the same apps in the same places, pinned ones included, now as launchers in
      `~/Desktop`.
- [ ] The desktop at rest is within the bar above (CPU, commits, requests in 60 s), or the poll is 15 s and the
      outcome says why.
- [ ] Folders and files in `~/Desktop` show on the desktop, and each opens as decided; no `Exec=` line is ever run.
- [ ] A new app gets one launcher; a deleted launcher stays deleted; a turned-off app's launcher is hidden.
- [ ] Files opens a launcher's app.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy. The first sign-in after it writes the launchers into `~/Desktop`.

## Owner decisions

- Asked 2026-12-02 (owner): "investigate the functionalities to create directories on desktop and group the existing
  apps on desktop in directories." The controller chose the Unix way: the desktop is a real folder, and grouping apps
  means moving their launchers. The controller's calls listed for the owner: a new app gets a launcher once, and a
  folder opens in Files.

## Outcome (2026-12-04)

Built in `cb48c394` (1.497.0) to `0f168347` (1.503.0), corpus pages in `aca570a5`. Ready for deploy.

- **`desktopFolder.ts`** (core, beside `Desktop.tsx`): lists `~/Desktop` (making it on a 404), reads each launcher
  once per modification time and size, writes `[Desktop Entry]` / `Type` / `Name` / `X-Imbatranim-App`, and one rule
  (`launchersToWrite`) gives each shown app a launcher once: the first run is the seeding, later runs a new app. An app
  a launcher already names is only recorded; a taken file name gets `-2`. Nothing is written before the server's copy
  of the desktop store is read, or while a launcher in the listing is unread. `useDesktopFolder.ts` holds the refresh.
  20 tests.
- **Desktop store version 2:** keys `<id>` become `launcherFileName(id)` (`linux:firefox` to
  `linux-firefox.desktop`), pins kept, `seeded` and `launched` added; a key already ending in `.desktop` is left alone.
  The store writes its dotfile only once the server's copy is read: zustand writes a migrated state straight back at
  import, from the local mirror, and sign-in flushes before it reads, so a stale browser would have reset the record.
  `retiredApps.ts` moves positions under the new keys. Tested with the dev account's real blob and with a pending
  retired pair after rehydration.
- **The desktop** draws launchers in registry order, then folders, then files (dotfiles and unopenable launchers
  hidden); a launcher opens its app, a folder opens Files there, a file opens with `resolveOpener`'s app or Files at
  `~/Desktop`. `DesktopIcon` takes `label` and `icon` instead of `app`. Glyphs copy Files' list (`entryGlyph.ts`).
- **Start:** "Add to desktop" after Pin/Unpin, disabled while a launcher opens the app. **Files:** a `.desktop` naming an
  installed app opens it (`lib/launcherFile.ts`); any other opens as text.
- **The poll is 15 s, not 5 s.** At rest for 60 s in the dev container (CDP task time, React commits, requests;
  `idle.mjs` rebuilt from research-performance-sweep-1's method): before 0.134 and 0.156% of a core, 12 commits, 5
  requests; at 5 s 0.160 and 0.167% (0.171-0.225% under load), 12 commits, 16 requests; at 15 s 0.133 and 0.139%, 12
  commits, 9 requests. 5 s missed 0.15% and 15 requests, so the poll went to 15 s as decided. This account's baseline
  (12 commits, 5 requests, more apps than round 2's empty desktop) already sits near the bar; the owner is asked on
  the board whether to go back to 5 s.

Walk (dev container, Playwright, 1280x800 unless named). On today's build Notepad and Terminal were dragged and
pinned (Calculator was pinned already) and all 38 icon positions noted. After the sync and a new sign-in: `~/Desktop`
held 38 launchers, every icon at the same place, the three pins kept, the store at version 2 with `seeded` and 38 ids.
`mkdir ~/Desktop/Games && touch ~/Desktop/notes.txt` in the Terminal showed up in 2.8 s at 5 s and in 1.3 and 13.4 s
at 15 s. Notepad's launcher opened Notepad, Games opened Files at Home > Desktop > Games, notes.txt opened in Notepad.
Paint turned off in Settings left the desktop with `paint.desktop` kept, and came back at its place when turned on.
In Files, `notepad.desktop` opened Notepad; `solitaire.desktop` moved to the Trash left the desktop in 1.8 s and stayed
gone after a reload. A browser holding the version 1 local mirror signed in without resetting the record. Start's "Add
to desktop" brought Solitaire back to its old place and then showed disabled. `cat ~/Desktop/notepad.desktop` printed
the four lines above.

Shots (scratch, not committed), read: before 1280 Apricot light, before 390 Apricot dark, after 1280 (Games and
notes.txt after the launchers, Notepad and Terminal where they were dragged), after 390 Apricot dark (same order; the
two pins clamp to the right edge).

Findings the brief did not name:

- **A hidden `.desktop` held up the seeding** (fixed in `0a68909a`): the listing skipped dot-named entries but the
  "every launcher read" check counted them.
- **The phone grid runs past the screen's width with several pins.** `layoutIcons` counts phone rows from the icons
  alone, not the cells pinned icons take, so with three pins clamped from 1280 px places and 40 items the fifth column
  starts at x 328. Brief 125 saw the same before this change; not touched here.
- **`0f168347` was not made by this builder**: it holds the 15 s change and its bump, committed 15 s before this
  builder's own commit of the same change, which was then dropped as a version-only duplicate.

Checks: `npm run check` exit 0 (a first run failed in lint on an internal worker timeout under a load average of 60;
the rerun passed). `bash corpus/lint.sh` OK. Not checked: Classic dark, a real phone.
