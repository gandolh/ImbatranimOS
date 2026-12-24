---
title: What the Icons row left open
created: 2026-12-24
status: promoted
tags: [icons, settings, linux-apps]
---

# What the Icons row left open

Promoted on 2026-12-24 to [brief 258](../briefs/todo/258-a-linux-app-that-is-removed-fast-leaves-the-list.md), [brief
260](../briefs/todo/260-the-icon-sets-sizes-are-checked-when-the-pin-moves.md), [brief
268](../briefs/todo/268-an-icon-set-is-applied-when-it-arrives.md), [brief
269](../briefs/todo/269-an-icon-is-asked-for-again-after-a-lost-connection.md), [brief
278](../briefs/blocked/278-a-linux-apps-icon-fills-its-tile.md) (waits for its drawing) and [brief
279](../briefs/blocked/279-settings-list-of-apps-shows-icons-at-full-size.md) (waits for its drawing).

From [brief 191](../briefs/done/191-settings-offers-fluent-and-whitesur-icons.md), built 2026-12-24. None of these
blocks the row; each is a small call or a small change.

- **A Linux app's icon stays small on the white tile.** On the desktop and in Start a built-in app's theme icon is
  drawn at the tile's full size with no tile of ours. A Linux app's icon, its own or the theme's, is still drawn at
  half the size on the white tile, as before the row. Under Fluent or WhiteSur the two kinds now look unlike each
  other side by side.
- **The download sizes are written in the desktop** (`ICON_THEMES` in `appearanceStore.ts`: 4.3 and 4.9 MB at today's
  pin). The package list carries no sizes, so the numbers drift when Updates moves the pin.
- **A download is applied only while Settings is open.** Closing Settings during a download leaves the theme
  installed and the choice as it was; the next click on its card applies it at once.
- **An icon that failed once stays ours until the choice changes or the page loads again.** A lost connection during
  the first load of a theme's icons is not retried.
- **The samples ask the backend.** With our own set chosen the desktop asks for no icon, but Settings → Appearance
  shows three sample icons of each installed theme and asks for those while it is open.
  Settled 2026-12-24 (planner): it stays. The samples show a set that is on the machine, and the desktop, Start and
  the windows ask for nothing under our own set, which is what brief 191's line was for.
- **WhiteSur's drawings follow macOS closely** (the Finder face, the Safari compass, the Photos flower). Whether that
  is wanted on a public demo is the owner's call; the theme is one entry to take out of the row's code.
  Settled 2026-12-24: the owner looked at the three sets and all stay
  ([decisions-app-icons.md](../wiki/decisions-app-icons.md)). WhiteSur stays out of pictures the repository publishes.
- **Linux apps misses a job that ends before its first look.** `LinuxAppsSettings.tsx` refreshes its list and Start
  only for a job it saw running. A theme's removal took 88 ms in the dev container, and the removed row stayed
  listed for the three minutes a walk watched it. The Icons row reads any ended job, so the icon choice is right;
  the pane's own list and Start's entries are not.
- **The Apps list in Settings draws every icon in a small round chip**, a theme's icon too. The brief asked for the
  desktop, Start and the taskbar; the chip was left as it is.
