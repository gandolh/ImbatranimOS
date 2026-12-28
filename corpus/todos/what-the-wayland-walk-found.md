---
title: What the Wayland walk found
created: 2026-12-26
status: promoted
tags: [linux-apps, wayland, chromium, sdl, sound]
---

# What the Wayland walk found

Promoted on 2026-12-27 to [brief 309](../briefs/done/309-sdl-games-play-with-their-sound-on.md), [brief
310](../briefs/done/310-a-game-that-needs-opengl-opens.md), [brief
311](../briefs/done/311-an-x11-app-pastes-romanian-letters-whole.md), [brief
312](../briefs/done/312-gtk-3-apps-with-their-own-title-bar-get-three-buttons.md), [brief
313](../briefs/done/313-an-x11-app-that-starts-full-screen-is-full-screen.md) and [brief
320](../briefs/done/320-the-linux-apps-pages-say-what-is-true.md).

Left by the walk of [brief 205](../briefs/superseded/205-linux-apps-start-on-wayland.md), which installed Chromium,
VSCodium and two SDL games in the dev container and tried them before and after. The brief has the tables. The first
point had [brief 287](../briefs/done/287-a-trial-of-chromiums-sandbox-in-the-container.md), a trial that shipped nothing.

The owner left Chromium and VSCodium out on 2026-12-27, so brief 205 closed without a build and the points marked
"(Closed.)" below need nothing more. The others have the briefs named above.

- (Closed.) **Chromium doesn't start.** Its sandbox needs user namespaces or a setuid helper, and the container gives neither.
  It starts with `--no-sandbox`, which takes away what keeps a web page from the person's files. VSCodium was only
  tried with that flag. Not checked: whether the production container is the same, and which other apps built on
  Chromium's engine there are in the pane.
  [The three ways out are measured](../wiki/research-chromium-sandbox.md), and the owner chooses.
- (Closed.) **The shared memory folder holds 64 MB,** Docker's default. VSCodium on Wayland, maximised on a screen of scale 2,
  maps 69 MB at 1440x900 and 100 MB at 1920x1080, and ends at its start. What an app keeps there counts against the
  container's memory.
  VSCodium needs this as well as a [working sandbox](../wiki/research-chromium-sandbox.md).
- (Closed.) **An SDL game gets no OpenGL.** SDL draws on Wayland only through OpenGL or Vulkan, and Nix's apps don't find a
  driver in the container. With Nix's Mesa named by hand, SDLPoP opened on Wayland. On X11 it plays without. Mesa was
  [measured and not built](../wiki/research-opengl-for-linux-apps-measured.md).
- (Closed.) **SDL's PulseAudio driver crashes on the session's sound server.** LTris2 and Tux Paint end at their start with it,
  and SDLPoP does with its sound on. With sound off, SDLPoP and LTris2 run. They start and are heard since
  [brief 309](../briefs/done/309-sdl-games-play-with-their-sound-on.md).
- (Closed.) **Pasting `ăâ` into an X11 app arrives broken.** Seen in Chromium on X11. On Wayland the same paste is whole. Tk and
  Emacs did it too, from the second paste on, and paste whole since
  [brief 311](../briefs/done/311-an-x11-app-pastes-romanian-letters-whole.md). Chromium wasn't tried again.
- (Built on 2026-12-28 for GTK 3 apps, brief 312. Chromium and VSCodium weren't tried again.) **An app that draws its own
  title bar on Wayland shows Close alone.** Firefox does today, and Chromium and VSCodium did once they were on Wayland.
  The cause wasn't looked for. A GTK 4 app has its three buttons.
- (Closed.) **VSCodium on Wayland still starts Xwayland:** its keyboard module opens the X display.
- (Closed.) **LTris2 asks for full screen at its start and gets a window of one pixel** on X11.
- (Closed.) **VS Code can't be installed from the pane.** It isn't in the binary cache, and the machine builds nothing.
- **`docs/architecture.md` says that copy and paste doesn't cross to X11 apps.** It does, but for the letters above.
