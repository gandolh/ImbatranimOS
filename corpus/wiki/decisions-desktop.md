---
summary: The desktop is ~/Desktop (decided 2026-12-02, built 2026-12-04 in brief 126) — folders and files on it are real, an app icon is a launcher (a freedesktop desktop entry naming the app in X-Imbatranim-App, never run through Exec=), today's icons were seeded once in place, a new app gets one launcher once, a folder opens in Files, positions are keyed by file name, and the folder is listed every 15 s because 5 s missed the at-rest bar.
updated: 2026-12-27
---

# Decisions: the desktop

Split from [decisions-estate-era.md](decisions-estate-era.md), which is at the
page limit. Same rule: changing an entry needs an explicit revisit and a
`log.md` entry. How it works is on [ui-desktop-layer.md](ui-desktop-layer.md);
the terms are in [glossary-desktop.md](glossary-desktop.md).

## 2026-12-02 — The desktop is `~/Desktop`, and app icons are launchers in it

Asked by the owner on 2026-12-02: make folders on the desktop and group the
apps in them. Built 2026-12-04 (brief 126).

- **The desktop draws the home root's `Desktop` folder**, XDG's default
  desktop directory, as GNOME, KDE and Xfce do. It makes the folder when it is
  missing and shows everything in it but dotfiles.
- **An app icon is a launcher**: a freedesktop desktop entry named after the
  app id with `:` turned into `-` (`notepad.desktop`, `linux-firefox.desktop`),
  holding `Type`, `Name` and `X-Imbatranim-App=<app id>`. The spec keeps `X-`
  keys for vendors.
- **No `Exec=` line is ever run.** The desktop and Files open the app the
  launcher names through `openApp`, so a file dropped in `~/Desktop` can't
  start a program. A launcher with no `X-Imbatranim-App`, or naming an app that
  isn't installed or is turned off, is hidden on the desktop and in search
  (since 2026-12-27) and stays in the folder; a retired built-in's launcher
  opens its successor.
- **Seeded once.** The first sign-in after the upgrade wrote a launcher for
  every app the desktop showed (the enabled apps minus Settings), at the place
  its icon had. The desktop store records that the seeding ran and every app
  id that has had a launcher.
- **A new app gets a launcher once** (controller's call; the owner may
  overrule): a marketplace install, a new Linux app or a built-in added later,
  as a Windows installer adds a shortcut. One the owner deletes stays deleted.
  Start's app menu has "Add to desktop" for the rest. Rejected: GNOME's way,
  where an install adds nothing and every launcher comes from "Add to desktop".
- **A folder opens in Files at that folder** (controller's call; the owner may
  overrule), as on every desktop. Rejected: a grid of the folder's icons over
  the desktop, like an Android home-screen folder or KDE's folder popup.
- **Positions are keyed by file name** (desktop store version 2). A renamed
  item loses its place, as on GNOME, and the grid takes it back.
- **No file watch; a poll.** The desktop lists the folder on mount, after its
  own writes, when the tab becomes visible, when a window closes, and every
  15 s while the tab is visible. The brief set 5 s with a bar for the desktop
  at rest over 60 s: at most 0.15% of a core, unchanged React commits and at
  most 15 requests. Measured in the dev container on 2026-12-04: before the
  change 0.13-0.16%, 12 commits, 5 requests; 5 s gave 0.16-0.17% (0.17-0.23%
  on a loaded machine), 12 commits, 16 requests; 15 s gave 0.13-0.14%, 12
  commits, 9 requests. So the poll is 15 s, as the brief decided for a miss. A
  watch capability (the 2026-08-07 backlog's live-folders-fs-watch) would
  replace it.
- **Rejected: keep drawing apps from the registry and store folders of apps in
  a dotfile.** That is a second, fake file system beside the real one, against
  "the OS is real". With launchers, grouping apps is moving files, which the
  Terminal and Files already do, and the next briefs (New folder, drag into a
  folder) work on plain files.
- **Why it is hard to reverse:** the upgrade wrote files into every owner's
  home and moved the saved positions to new keys.
