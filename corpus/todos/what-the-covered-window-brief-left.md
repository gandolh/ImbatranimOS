---
title: What the covered-window brief left
created: 2026-12-24
status: promoted
tags: [linux-apps, idle-cover, wayland-host]
---

# What the covered-window brief left

Promoted on 2026-12-24 to [brief 266](../briefs/done/266-the-idle-cover-asks-every-covered-linux-window.md) (built 2026-12-26), [brief
267](../briefs/done/267-a-linux-window-nobody-sees-is-quiet-from-its-first-moment.md) and [brief
282](../briefs/done/282-a-film-is-sharp-when-its-window-comes-back.md) (closed, nothing changed).

From [brief 208](../briefs/done/208-a-covered-linux-window-goes-quiet.md), built 2026-12-24. A Linux window that
nothing can be seen of is hidden from the host, and the tab remembers whether it was drawing for the idle check.

1. **The idle cover can come sooner than before in one case.** A covered window that sent no frame in the three
   seconds before it was covered is remembered as not drawing, and the idle check never looks at it again
   (`askCovered` in `apps/core/src/modules/linux-windows/connection.ts` skips a window whose `drawing` is false). A
   terminal that rests when it is covered and starts printing later, such as a build after a long wait, no longer
   holds the cover off, and the cover freezes the session's apps. Before brief 208 its frames arrived and held it
   off. Closing it needs an idle check that can ask, wait for a look and decide after it:
   `apps/core/src/shared/hooks/idleLock.ts` decides at once today, and `useIdleLock.ts` gives it one yes or no.
   Named by the builder of brief 208, read from the code, not run.
2. **A film is in coarse blocks for under a second after its window is uncovered.** The host starts the window's
   video stream again when it is shown, and part of the picture is coarse until the stream settles. The same happens
   after a minimised window comes back; it is new for a window that was only covered. Seen by the builder of brief
   208 in its captures at 300 ms.
3. **`apps/wayland-host/PROTOCOL.md` says `toplevel_visible` is sent for a minimised window or another workspace
   only.** Since brief 208 the tab also sends it for a window wholly behind others, and for the look of the idle
   check.
4. **A Linux window that is restored minimised, or onto another workspace, is told hidden late.** `created()` in
   `connection.ts` adds the window, and the host learns that nobody sees it only at the next change of the window
   store. Until then the host draws and sends it. Read by the builder of brief 208, not measured.
5. **The corner a floating window leaves open is a number in the code.** `WINDOW_CORNER_PX` in `connection.ts` is 12,
   and `--k-radius-window` in `apps/core/src/index.css` is 12px in one theme and 0px in the other. Nothing fails when
   a theme gets a larger corner; a window behind it would then go quiet with a few of its pixels in sight.
