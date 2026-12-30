---
title: A Linux app's picture trails a dragged edge
created: 2026-12-27
status: promoted
tags: [linux-apps, window-manager, performance]
---

# A Linux app's picture trails a dragged edge

Promoted on 2026-12-27 to [brief 317](../briefs/done/317-a-linux-apps-picture-keeps-up-with-a-dragged-edge.md).

Measured in the walk of [brief 214](../briefs/done/214-snapped-windows-share-their-edge.md), which asked for 100 ms and
got a median of 118.

- **What a person sees:** when the edge between a window of ours and a Linux app is dragged, the frame follows the
  pointer at once. The app's picture inside it stays at its old width for 85 to 133 ms after the pointer stops (15
  samples on a monotonic clock, 1 of them within 100 ms). The machine was busy with other work at the time.
- **Where the time goes:** the tab sends the app a new size at most every 50 ms, the Wayland host works in steps of
  33 ms, and the app has to draw. With one size every 16 ms the medians were 116 and 100 ms, so the tab alone doesn't
  reach the number, and the 50 ms stayed.
- **Why it wasn't mended there:** the host was not brief 214's to change.

It belongs with the rendering plan ([201](../briefs/todo/201-where-a-linux-windows-frame-spends-its-time.md) and
the briefs after it), which measures the host's path on a quiet machine first.

Done when the number is read again on a quiet machine, and either it is within 100 ms or a rendering brief names the
step that holds it back.
