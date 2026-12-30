---
summary: The first Linux apps layer (briefs 01-06) as built, 2026-11-03 - Nix in the image with Firefox, the Wayland host, input and title bars, popups, the Linux apps pane, lifecycle and sleep - moved unchanged out of status.md to keep it under its line cap. Branch, sizes and what each brief proved. Later: 89 (2026-11-17, fixed 2026-11-19), a playing video as VP8, JPEG when the tab can't decode it. On 2026-12-14 (brief 170) the pin moved to NixOS 26.11; since 2026-12-16 (brief 173) Updates offers Rebuild when a newer image pin left the apps on an older build. Since 2026-12-24 (brief 208) a Linux window that nothing can be seen of goes quiet too, and the idle cover comes no sooner for it. Since 2026-12-26 (brief 271) an open GTK 4 app follows the icon set and the mode. Since 2026-12-30 (brief 206) a film keeps the screen on, a video its app names is a stream from its third frame, and a cropped picture shows its part.
updated: 2026-12-30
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
stops it; since 2026-12-27 it [waits 24 hours, frozen](decisions-sessions-and-weight.md#how-a-left-desktop-is-kept)), sleeps under the cover screen, and goes quiet when hidden or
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
- **The idle cover asks every covered window first.** The cover freezes the session's apps, and a covered window sends no
  frames. So at the deadline the idle check asks as always whether media plays or a window in sight draws, and if not, the
  tab shows every covered Linux window for 4 s and asks again ([brief
  266](../briefs/done/266-the-idle-cover-asks-every-covered-linux-window.md), 2026-12-26; until then the tab only
  remembered whether a window drew just before it was covered). A frame of 64 by 64 pixels or more in the last 3 s counts:
  the first second of a look is the host's resend and the app catching up, and a blinking cursor is too small. One that
  draws starts a new period. Somebody who moves during a look stops it, and a window uncovered during it stays shown.
  Without a covered window the cover comes at the deadline itself. It also decides at once in a hidden tab, which gets no
  frames, on the return to a tab, and while the cover is up.
- **Measured** in the dev container with mpv playing a generated 960x540 picture at 30 frames a second, three runs of
  20 s for each state: visible 458 to 463 frames and 30.5 to 31.0% of a core in the host, covered 0 frames and 3.9 to
  4.0%, minimised 0 frames and 3.9 to 4.0%. An earlier pass of the same walk had the visible window at 547 to 553
  frames and 14.7 to 15.0%, with the other two states unchanged; what puts a session in one or the other was not
  looked for. Uncovering painted the first new frame 30 to 81 ms after the store changed, also while the cover was
  dragged and not dropped. With the idle cover at 5 minutes (2026-12-26, a tab for each), a covered terminal
  that rested for 200 s and then printed a line every second was not covered in 12 minutes, one at rest was covered at
  304.1 s, and one that stopped printing after 100 s at 304.1 s too.
- **The limit.** A covered window is asked as one in sight is: by what it drew in 3 s at the deadline. A build that prints
  a line every ten seconds can be between two lines just then, and the cover comes, whether its window is covered or not.
  A tab that is hidden at the deadline is covered at once, whatever its windows draw.

## Later: an open GTK 4 app follows the icon set (2026-12-26)

Since [brief 271](../briefs/done/271-an-open-gtk-4-app-follows-a-new-icon-set.md) (ready for deploy) an open GTK 4 app
shows a new icon set within two seconds, as the desktop and GTK 3 apps do, and a plain one goes dark with the desktop. It
takes all its settings from our Settings portal, which answers what the app's own file says or else GTK 4's own value
([decisions-linux-apps-icons.md](decisions-linux-apps-icons.md#gtk-4-takes-every-setting-from-our-settings-portal)).

## Later: a Linux app that hangs can be closed (2026-12-27)

Since [brief 209](../briefs/done/209-a-linux-app-that-hangs-can-be-closed.md) (ready for deploy) × on a Linux window also asks the app whether it
still answers (`xdg_wm_base.ping`). After 5 s without an answer the desktop says "Foot isn't responding", with Wait and Force quit. A late answer
closes the dialog. Force quit sends `SIGKILL` to the window's one process through System Monitor's route, and the dialog says how many windows go
with it. The question is one for an app, not for a window. "Force quit…" in the taskbar menu, and in the phone's windows list, asks first.

- **No ping for an X11 app:** smithay has none, so the taskbar menu is the way out for one. The row is missing when an app doesn't say its process.
- **A frozen session drops the question.** Under the cover screen an app is stopped by us, so it is not "not responding". × asks again afterwards.
- **At rest nothing runs:** 0 ms of CPU over 20 s with no window open.

## Later: a dialog stays with its window (2026-12-27)

Since [brief 210](../briefs/done/210-a-dialog-stays-with-its-window.md) (ready for deploy) the host passes on which window a dialog belongs to and
whether it is modal (`parent` and `modal` in its `PROTOCOL.md`). `apps/core/src/shared/store/windowDialogs.ts` answers "this window and its dialogs,
in order", and the window store raises, hides, shows and moves by it. A family has one taskbar button, one row in the phone's list, one cell in
Alt+Tab and one attention mark. A modal dialog puts a transparent cover over its window's body. A window that draws its own title bar has that under
the cover too, so the cover's top 46 px move it.

- **On a phone** a dialog that fits opens at its own size, centred; one that doesn't covers the screen, as before.
- **A dialog of a window out of sight** (minimised, or on another workspace) waits there and marks the window's button.
- **Who says modal:** a Qt 6 app does (`xdg-dialog`). A GTK 3 app on Wayland doesn't, and smithay doesn't read an X11 app's modal state. For those
  a press on the window still leaves the dialog above it; the keyboard goes to the window, and the app decides what it does with the keys.

## Later: an app opens where it was started (2026-12-27)

Since [brief 211](../briefs/done/211-an-app-opens-where-you-started-it.md) (ready for deploy) each start from the desktop has an id. The tab keeps it
with the app, the workspace and the time (`apps/core/src/modules/linux-windows/launches.ts`), the backend puts it in that one start's environment, and
the host hands it back as `launch` on `toplevel_created`. The rules are on
[the decisions page](decisions-linux-apps-built.md#a-linux-app-opens-on-the-workspace-it-was-started-from).

- **Which start a window belongs to:** the one its id names while that one has no window yet, else a start of the same app that still waits, else the
  one its id names if the app or the process is the same. A second Firefox window comes from the copy that runs, under the first start's id.
- **A program started in a terminal** carries the terminal's id. It counts only for the terminal's own windows, so the program opens as before.
- **A dialog** opens with its window, and a window that comes back after a reload goes where it was: neither asks for a start.
- **The keyboard:** a Linux window that opened from Start used to leave the keyboard on the Start button until a click. One that was waited for
  takes it now. A window nobody started from the desktop still opens on top and leaves the keyboard where it was.

Since [brief 212](../briefs/done/212-full-screen-is-full-screen.md) (2026-12-27) an app that asks for full screen gets the whole browser tab, without title bar and taskbar, and `configure` tells it so
(`fullscreen`). Before, its window was maximised and the app was told only that. The rules are on
[the decisions page](decisions-linux-apps-built.md#a-linux-apps-full-screen-fills-the-browser-tab).

- **The window keeps its place, half and maximised state** under `fullScreen` in the window store, also through a reload.
- **The taskbar** is away while the front window is full screen. A touch-only screen keeps it, and the window ends above it.
- **An app that starts full screen** gets it as soon as the tab knows its window. An X11 app's wish is heard since
  [brief 313](../briefs/done/313-an-x11-app-that-starts-full-screen-is-full-screen.md) (2026-12-28), said before its window shows or right after.

## Later: SDL games start with their sound on (2026-12-28)

SDL copies the name of the default source without a look at whether there is one, so LTris2, SDLPoP and Tux Paint
crashed at their start. The sound server now names the monitor of its sink, as PulseAudio does, and answers a client
that asks for it. The list of sources stays empty: Firefox offers every source there as a microphone, a monitor too.
Recording is refused as before. SDL games also write more sound than they are asked for. The server counts
that surplus since [brief 309](../briefs/done/309-sdl-games-play-with-their-sound-on.md), and a game that ran dry once
is heard again.

## Later: NixOS 26.11 (2026-12-14)

Brief 170 (0f6e67ec, 1.630.0, ready for deploy) moved the pin to `nixos-26.11.2320.ff8c1669a92f` before 26.05's end of
support on 2026-12-31: Firefox 159.0 to 162.0, GIMP 3.0.8 to 3.2.8, LibreOffice 25.8.5.2 to 26.8.3.1, Xwayland
24.1.14 to 24.1.15. Each opened, took the keyboard, opened and saved a file and closed in the dev container; Firefox and
Writer together use 0.5% more memory. Moving three installed apps through Settings → Updates took 8 min 24 s and
1,488 MiB, with Nix at 754 MiB RSS and `/nix` at twice the apps' size until Free space. A new image's pin never
rebuilds installed apps, since boot never downloads: they stay on the old release until an Update or Upgrade from
Settings ([the brief](../briefs/done/170-the-linux-apps-move-to-nixos-26-11-before-26-05-ends.md)). The pane reads an app's version from every store path, so GIMP and LibreOffice show one too (2026-12-15, [brief 172](../briefs/done/172-the-linux-apps-pane-reads-every-apps-version.md)). Settings → Updates offers Rebuild when an installed app was built from another commit than the current pin's (each profile element's locked `url` names it): the same rebuild onto the pin the desktop has, with no pin move, after the Linux apps are closed. In the dev container it moved three apps from 26.05 to 26.11.2320 in 180 s, with Nix at 739 MiB RSS (2026-12-16, [brief 173](../briefs/done/173-updates-rebuilds-the-apps-a-newer-image-pin-left-behind.md)). Update and Upgrade now list each app from its installed version too, a finished job's title reads "Rebuilt on NixOS 26.11, build 2320 (…)", and the Rebuild deletes the previous pin's generation when Go back can't use it (2026-12-20, [brief 176](../briefs/done/176-update-and-upgrade-count-from-the-installed-versions.md), 1.661.0, ready for deploy).

## Later: an X11 app pastes whole, again and again (2026-12-28)

From the second paste into the same window on, Tk and Emacs got broken letters, because the window manager refused the
paste that was over once more. A finished paste leaves its list since
[brief 311](../briefs/done/311-an-x11-app-pastes-romanian-letters-whole.md), the fourth change to the vendored smithay.
The desktop's text is offered as X's old `STRING` only when Latin-1 holds every letter. xterm with no language set
stays in Latin-1 and shows `#` for `ă`.

## Later: the host hears what an app says about its picture (2026-12-30)

Since [brief 206](../briefs/done/206-the-host-listens-to-what-apps-already-say.md) (ready for deploy) the host takes three
Wayland extensions that it ignored before.

- **"This is a video"** (content type): VP8 from the third frame instead of the sixth, as mpv says it. Chrome 159, which
  draws in software here, never does.
- **"Keep the screen on"** (idle inhibit): while a window that asks can be seen, the tab holds the browser's Screen Wake
  Lock, over https or on localhost only. The desktop's own cover screen keeps its own rule.
- **"Show only this part"** (viewport source): the host copies that part alone. A window on one stretched pixel, as
  GStreamer's video sink makes, is as sharp as the screen.
