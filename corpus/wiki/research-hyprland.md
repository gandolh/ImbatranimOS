---
summary: Research (2026-12-23) on what our window manager and Wayland host can take from Hyprland, a tiling Wayland compositor. Its looks and GPU work don't fit; its window rules do. Five gaps in our Linux windows are worth a brief each - a covered window keeps streaming (every window behind the front one on a phone), a hung app can't be closed, dialogs open as strangers, a slow app opens on the wrong workspace and takes the keyboard, and full screen only maximizes. Four more are the owner's taste. Filed the same day as briefs 208 to 214, two of the four taste ideas among them; nothing is built.
updated: 2026-12-30
---

# Research: what we can take from Hyprland (2026-12-23)

**We learned** that Hyprland's looks need a graphics chip and break our "no glass" rule, but its rules for ordinary
windows (hung, covered, dialog, full screen) fill five real gaps in ours. **You should** build those five as small
briefs, starting with the covered window, and leave tiling, effects and plugins alone.

**Filed the same day**, at the owner's word: the five gaps are briefs 208 to 212, in this page's order, and two of the taste
ideas are 213 (windows remember their size and place) and 214 (snapped windows share their edge). Where a brief differs
from this page, the brief is right: it was written with the code open.

The question was about [Hyprland](https://github.com/hyprwm/Hyprland) and the desktops its README shows. The code was
read, not run. No measurement was made for this page. Files, commits and what wasn't read:
[research-hyprland-sources.md](research-hyprland-sources.md).

## How it is built, next to ours

| Step | Hyprland | Here |
|---|---|---|
| Apps talk to | Its own Wayland server: 70 protocol objects, one class each | The Wayland host, on smithay: the few extensions our apps needed |
| Windows are arranged by | The same C++ process | The browser's window manager; the host only knows sizes and focus |
| The picture is made by | The graphics chip, all windows into one image per screen | The host packs each window's changed pixels; the browser puts the windows together |
| It goes to | A screen, a window of another Wayland desktop, or nowhere (headless), through its library aquamarine | A browser tab, over a WebSocket |

So its drawing code has nothing to give us, and we don't need its protocols one by one. What carries over is what it
decides about a window, because our window manager has the same decisions to make.

**The three desktops in its README** are a space game drawn between the windows, a pixel-art castle with scroll-shaped window
frames, and a neon planet with floating panels. All three are decoration: wallpaper, frames, shaders and
separate panel programs. We have themes for that, and the owner's rules there are settled
([decisions-themes.md](decisions-themes.md)).

## Worth a brief each

In this order. Sizes are a guess at the change, not a measurement.

### 1. A covered window goes quiet (small)

- **Hyprland:** walks the windows front to back and drops whatever is fully covered before drawing.
- **Here:** a Linux window counts as shown unless it is minimised or on another workspace. One that sits behind a maximised
  window is still encoded, sent and drawn. On a phone or tablet every window opens maximised, so every Linux window behind the
  front one costs data and battery. A covered 720p video at 30 frames a second is about 30% of a core in the host, worked out
  from the 10 ms a frame in [research-rendering-plan.md](research-rendering-plan.md).
- **Take:** the tab works out which windows are fully covered and sends the `toplevel_visible` message it already has.
  No protocol change. Wait about half a second before hiding, show at once.
- **Watch:** a Linux window that draws holds off the idle cover, which freezes apps. A covered one that goes quiet must not
  let the cover come sooner than today.

### 2. A hung Linux app can be closed (medium)

- **Hyprland:** pings each app every 1.5 s. After five misses it asks "Terminate or Wait"; Terminate kills the process.
- **Here:** × sends a polite request and nothing else. If the app hangs, its window stays until the owner finds the process
  in System Monitor. The host never pings.
- **Take, changed:** ping only when the owner presses ×, not on a timer, since the host must use no CPU at rest. No
  answer in about 5 s opens a dialog with "Wait" and "Force quit". An app that answers is alive, perhaps asking about
  unsaved work, and is left alone.
- **Watch:** apps frozen under the cover screen don't answer either. smithay has the ping for Wayland apps, but only
  the name of the X11 one, so X11 apps need a little code of ours.

### 3. A dialog stays with its window (medium)

- **Hyprland:** a dialog opens over the middle of its parent. While a modal one is open, a Wayland parent takes no clicks
  or keys and is dimmed.
- **Here:** the host ignores which window a dialog belongs to. "Save changes?" opens at a random spot near the
  middle of the screen, can fall behind its own app, and has a taskbar button of its own.
- **Take:** pass the parent and "modal" to the tab. Open centred on the parent, keep it above, raise and minimise them
  together, and send a click on a blocked parent to its dialog. smithay has both parts, for X11 apps too.

### 4. An app opens where you started it (medium)

- **Hyprland:** starts each app with a token in its environment. A window that carries it opens on the workspace it was
  started from, without switching to it. The token lasts 10 s.
- **Here:** a new window always lands on the workspace showing now, on top, with the keyboard. Start LibreOffice, go on typing in
  another window, and the next keys go to LibreOffice.
- **Take:** a token for the workspace, as the standard `XDG_ACTIVATION_TOKEN`, which smithay can make. For the keyboard, our own rule: if the owner has typed or clicked in another
  window since the start, the new one opens behind it and marks its taskbar button. This is what "only the owner
  raises windows" already says for running apps.
- **Limit:** an app that hands over to a copy already running (a second Firefox window) doesn't carry the token. It
  opens as today.

### 5. Full screen is full screen (medium)

- **Hyprland:** keeps two answers apart, how large the window is and what the app is told. So a video can fill just its
  window while the app believes it has the screen.
- **Here:** full screen only maximises: the title bar and taskbar stay, and the app is never told it got it. What
  Firefox then does with a full-screen video is UNVERIFIED; the brief should look first.
- **Take:** a real full-screen state in the window manager, over the taskbar, told to the app, left with the app's own
  key. "Full screen inside the window" is a cheap extra once the two answers are apart.
- **With it:** enlarging a window shows a black edge until the app catches up. Hyprland stretches the last pixels
  over it. Using the theme's background instead of black is one line here.

## The owner's taste

| Idea | What it would be here | Lean |
|---|---|---|
| Windows remember their size and place | Each app reopens as it was left. Hyprland does it per rule, size only. Today our own apps open at the default size, up to 100 px off centre at random | Yes |
| Snapped neighbours share their edge | Drag the line between two halves and both resize: the useful part of tiling, with no new layout to learn | Yes |
| A Terminal that drops down on a key | Hyprland's "special workspace", for one app | Maybe |
| A command that drives the desktop | List, focus, move and open windows from the Terminal, and follow events, like `hyprctl`. Any program in the session could then do it, so it needs its own look at safety | Later |

## Weighed and left

| Idea | Why not |
|---|---|
| Tiling or scrolling as the layout | Replaces the taskbar-and-windows desktop that is locked. The shared edge above gives most of the use |
| Window groups (tabs) | Our heavy apps have tabs of their own |
| An overview of all windows | Needs scaled-down live windows, and a zoom beside a Linux window crashed Chromium ([decisions-linux-apps-built.md](decisions-linux-apps-built.md)) |
| Blur, glow, wobble, shaders | "No glass", and they need the graphics chip |
| Tearing, variable refresh, HDR, direct scanout | They are about a physical screen; ours is a tab |
| The `suspended` hint to apps | Our hidden windows already get no frame signal. Add it when an app is seen working while hidden |
| A slow tick for hidden windows | Off by default there too, per window. Add it when an app is seen stalling |
| Mouse capture for games | Wait for the graphics chip ([brief 204](../briefs/todo/204-a-trial-of-video-encoding-on-the-graphics-chip.md)); games are slow without it |
| Dragging between Linux windows and from Files | A real gap, but plain Wayland and not Hyprland's idea. Worth its own question |
| Plugins, a configuration language | Add-ons and Settings do this job |
| Using its code | Different language and shape. It is BSD-3-Clause, so ideas and short parts would be allowed with credit |

Content type, keeping the screen on and cropped video are built since 2026-12-30,
[brief 206](../briefs/done/206-the-host-listens-to-what-apps-already-say.md).

## Order and overlap

The first brief touches only the tab, so it can go any time except beside 206. The other four change the host, as 202, 203 and 206 do, so they go one
at a time with those. None needs the numbers from
[brief 201](../briefs/done/201-where-a-linux-windows-frame-spends-its-time.md).
