---
title: A Linux window with our title bar opens too short
created: 2026-12-27
status: promoted
tags: [linux-apps, window-manager]
---

# A Linux window with our title bar opens too short

Promoted on 2026-12-27 to [brief 318](../briefs/todo/318-a-linux-window-opens-as-tall-as-its-picture.md).

Seen in the walk of [brief 212](../briefs/done/212-full-screen-is-full-screen.md), and older than it. When an app lets
the desktop draw its title bar, the window that opens for it is about 10 px lower than the app's own picture.

- **What a person sees:** the bottom of the picture is cut. mpv opens a film of 640x360 and shows 350 of its 360 px. A
  terminal or an editor is told a height 10 px under the one it asked for.
- **Where it comes from:** `linuxWindowChrome` (`apps/core/src/modules/linux-windows/kind.ts:20`) adds 32 px for the
  title bar and the border. The bar is 30 px in the classic look and 40 px in Apricot
  (`apps/core/src/shared/components/window/Window.tsx:410`), and the border takes 2 more.
- **Touch:** on a touch screen the bar is 48 px. Windows open maximised there, so nobody sees it.
- **The smallest height** of a snapped Linux window reads the same number (`sharedEdge.ts`), so the shared edge stops
  10 px late.
- An app that draws its own title bar (Firefox, Mousepad) isn't touched.

It changes the size of every such window, so it wasn't mended beside full screen. The height belongs in one place that
both the bar and the frame read, as `taskbarHeight()` does for the taskbar.

Done when mpv shows all 360 px of a 640x360 film in both looks, and a test holds the two numbers together.
