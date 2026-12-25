---
summary: The first Linux apps layer (briefs 01-06) as built, 2026-11-03 - Nix in the image with Firefox, the Wayland host, input and title bars, popups, the Linux apps pane, lifecycle and sleep - moved unchanged out of status.md to keep it under its line cap. Branch, sizes and what each brief proved. Later: 89 (2026-11-17, fixed 2026-11-19), a playing video as VP8, JPEG when the tab can't decode it. On 2026-12-14 (brief 170) the pin moved to NixOS 26.11; since 2026-12-16 (brief 173) Updates offers Rebuild when a newer image pin left the apps on an older build. Since 2026-12-24 (brief 208) a Linux window that nothing can be seen of goes quiet too, and the idle cover comes no sooner for it.
updated: 2026-12-24
---

> Moved here unchanged from [status.md](status.md) on 2026-11-06.

01-06, the Linux apps layer, are done: Nix in the image with Firefox
headless, the Wayland host showing a window, input and title bars, popups and
Firefox in a window, the Linux apps pane, lifecycle and sleep
([decisions-linux-apps.md](decisions-linux-apps.md)). Their branch is
`claude/linux-apps-layer` (2026-11-02, PR 1). 01 is done (2026-11-03): proven
in the prod image and the dev container, pinned at
`nixos-26.05.13446.7dcdd87373d7` (`7dcdd873`). The image is self-contained
(base profile and package index baked in; boot never downloads) and grows
from 393 MB to 488 MB; Firefox is a 446 MiB download and 1.4 GiB in `/nix`.
Nix state lives in `/nix`, not the home, so backups keep restoring. 02 is
done: the Wayland host shows a Linux app's window in an OS window, one
socket per tab, frames as lossless WebP. 03 is done: pointer, US keyboard,
focus, resize and close, and title bars that follow the app (the Win7 bar on
request, else a frame). Both were walked again in the dev container on
2026-11-03 with foot and gtk3-demo, 19 checks passing. 04 is done: popups
and subsurfaces, and Firefox in an OS window, walked in the dev container
(menus, tabs, a download, a video; PSS about 500 MB idle, 160 kB/s
scrolling). While a Linux window is open, windows open with the fade only:
Chromium's renderer crashed when a zoom ran beside one. 05 is done:
Settings → Linux apps searches the release's list (streamed into a 12 MB
index), installs and removes from the tab that holds the session, and frees
space; installed apps appear in Start and launch into the tab. 06 is done:
an app lives with its tab (a reload within 30 s finds it, closing the tab
stops it), sleeps under the cover screen, and goes quiet when hidden or
minimized; tini is PID 1. The owner merged the branch into `main` on 2026-11-03 (PR 1, `0cba6ab`), and this repo's `main` merged it after the theme briefs. The
grill of 2026-11-03 settled what it left open
([decisions-linux-apps-built.md](decisions-linux-apps-built.md)).

49 (2026-11-06, `f8ec1e5`, 1.188.0, ready for deploy): a click on a Linux app's
notification runs its `default` action (`ActionInvoked`, then `NotificationClosed`
2) and raises the app's window when exactly one matches; the toast's × still
doesn't signal the app. Calls in
[decisions-linux-apps-input-files-look.md](decisions-linux-apps-input-files-look.md).

## Later: video as a video stream (2026-11-17)

89 (ready for deploy): a video playing in a Linux window goes as VP8 (libvpx in
the host through a C shim, WebCodecs' `VideoDecoder` in the tab) for a tab that
says on connect it decodes VP8, and as JPEG for any other; text beside it stays
lossless and a paused video still ends sharp. Measured at 46% of JPEG's bytes a
second for 75% of its host CPU under one CPU
([research-video-in-linux-windows.md](research-video-in-linux-windows.md)).
A fix round on 2026-11-19: the tab's decoder config names the host's colour
space (BT.601 matrix, limited range), so VP8 keeps the lossless frame's colours
in Chrome, and a tab whose decoder fails three times in ten seconds reconnects
without codecs and gets JPEG. Android Chrome is the owner's to try.
On 2026-11-23 (brief 110) an app that asks for attention (an xdg-activation request, or an X11 urgency
hint turning on) marks its window's taskbar button until the window is focused; the host raises nothing.
Brief 115 (2026-11-23) measured typing beside a playing video: foot's p95 rises 17 to 33 ms, from the video's
frames on the one CPU; an encoder thread wasn't built, since one queue on one CPU can't close half of it
([research-host-encoder-thread.md](research-host-encoder-thread.md)).
Since brief 116 (2026-11-23), Settings → Linux apps → "Show stream stats" draws each frame's rectangles by
encoding and the last second's fps, kB/s, shares and decode time over every Linux window.
Since 2026-12-23 one command measures where a frame's time goes, stage by stage, for five workloads on one CPU and on two
([research-rendering-measured.md](research-rendering-measured.md), brief 201's first half). The runs wait for a quiet hour.

## Later: a covered window goes quiet (2026-12-24)

Since [brief 208](../briefs/done/208-a-covered-linux-window-goes-quiet.md) the tab also hides a Linux window from the
host when nothing of it can be seen, with the `toplevel_visible` message it already had. The rule is in
`apps/core/src/modules/linux-windows/covered.ts`: a window's box, less every visible window above it on this workspace,
leaves nothing. Two snapped halves cover together; a floating window covers its box less 12 px on each side, for its
round corners; a window with a menu open is never covered; a window dragged by its title bar covers nothing until the
drop, because the store learns its place only then.

- **Hide late, show at once.** The host is told 500 ms after a window is covered, and in the same update that uncovers
  it. A minimised window and one on another workspace are told at once, as before, also one that comes back there after
  a reload ([brief 267](../briefs/done/267-a-linux-window-nobody-sees-is-quiet-from-its-first-moment.md), 2026-12-25). A new socket starts from "shown". The 12 px are `WINDOW_CORNER_PX` in
  `covered.ts`, and a test holds them to the largest `--k-radius-window` in the stylesheet.
- **The idle cover comes no sooner.** The cover freezes the session's apps, and a covered window sends no frames, so
  the tab remembers whether the window sent any frame in the 3 s before it was covered. When the idle check asks, such a
  window answers "drawing" and is shown for 4 s: the first second is the host's resend and the app catching up, and a
  frame of 64 by 64 pixels or more in the next three says it still draws. Any frame is remembered, whatever its size,
  because a terminal's first rows are smaller than that and fill the window once it scrolls; the look keeps the idle
  check's own size, or a blinking cursor would hold the cover off for good. What a window sends in the half second
  after it was covered doesn't count: a resting terminal redraws its cursor for the focus it lost. A window that comes
  back covered from
  another workspace is looked at the same way. So a covered window that stopped drawing costs one idle period more
  than a visible one, never one less.
- **Measured** in the dev container with mpv playing a generated 960x540 picture at 30 frames a second, three runs of
  20 s for each state: visible 458 to 463 frames and 30.5 to 31.0% of a core in the host, covered 0 frames and 3.9 to
  4.0%, minimised 0 frames and 3.9 to 4.0%. An earlier pass of the same walk had the visible window at 547 to 553
  frames and 14.7 to 15.0%, with the other two states unchanged; what puts a session in one or the other was not
  looked for. Uncovering painted the first new frame 30 to 81 ms after the store changed, also while the cover was
  dragged and not dropped. With the idle cover at 5 minutes, a covered terminal that prints a line every second held it
  off through two checks as before, one at rest was covered at the first check as before, and one that stopped
  printing was covered at the second check, where it was the first before.
- **The limit.** A window that sent nothing in the 3 s before it was covered and starts drawing by itself later (a
  build after a long `sleep`, a build that was between two lines) is not seen: it holds the cover off today and no
  longer does while it stays covered. The idle check asks once an idle period and cannot wait for a look; closing this
  needs a check that can ask again a few seconds later (`idleLock.ts`).

## Later: NixOS 26.11 (2026-12-14)

Brief 170 (0f6e67ec, 1.630.0, ready for deploy) moved the pin to `nixos-26.11.2320.ff8c1669a92f` before 26.05's end of
support on 2026-12-31: Firefox 159.0 to 162.0, GIMP 3.0.8 to 3.2.8, LibreOffice 25.8.5.2 to 26.8.3.1, Xwayland
24.1.14 to 24.1.15. Each opened, took the keyboard, opened and saved a file and closed in the dev container; Firefox and
Writer together use 0.5% more memory. Moving three installed apps through Settings → Updates took 8 min 24 s and
1,488 MiB, with Nix at 754 MiB RSS and `/nix` at twice the apps' size until Free space. A new image's pin never
rebuilds installed apps, since boot never downloads: they stay on the old release until an Update or Upgrade from
Settings ([the brief](../briefs/done/170-the-linux-apps-move-to-nixos-26-11-before-26-05-ends.md)). The pane reads an app's version from every store path, so GIMP and LibreOffice show one too (2026-12-15, [brief 172](../briefs/done/172-the-linux-apps-pane-reads-every-apps-version.md)). Settings → Updates offers Rebuild when an installed app was built from another commit than the current pin's (each profile element's locked `url` names it): the same rebuild onto the pin the desktop has, with no pin move, after the Linux apps are closed. In the dev container it moved three apps from 26.05 to 26.11.2320 in 180 s, with Nix at 739 MiB RSS (2026-12-16, [brief 173](../briefs/done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md)). Update and Upgrade now list each app from its installed version too, a finished job's title reads "Rebuilt on NixOS 26.11, build 2320 (…)", and the Rebuild deletes the previous pin's generation when Go back can't use it (2026-12-20, [brief 176](../briefs/done/176-update-and-upgrade-count-from-the-installed-versions.md), 1.661.0, ready for deploy).
