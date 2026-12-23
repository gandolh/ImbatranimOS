---
summary: Sources for the Hyprland research (2026-12-23) - the commits of Hyprland, its wiki and aquamarine, the file and line behind each idea, our own lines for each gap, and what was not read or checked. Nothing from the clones was run.
updated: 2026-12-23
---

# Sources: what we can take from Hyprland (2026-12-23)

For [research-hyprland.md](research-hyprland.md). Everything was read on 2026-12-23. The clones were read, never built
or run.

| Source | Commit | Read |
|---|---|---|
| [hyprwm/Hyprland](https://github.com/hyprwm/Hyprland), 0.57.0, BSD-3-Clause | `34a02223` (2026-12-22) | The files below, `README.md`, `LICENSE`, the three preview images |
| [hyprwm/hyprland-wiki](https://github.com/hyprwm/hyprland-wiki) | `ed87e1df` (2026-12-22) | Under `content/`: window rules, dispatchers, the dwindle and scrolling layouts, gestures, Xwayland, performance, IPC; the option tables were searched, not read through |
| [hyprwm/aquamarine](https://github.com/hyprwm/aquamarine) | `2148de7e` (2026-12-19) | `README.md`, parts of `src/backend/Wayland.cpp` and `Headless.cpp` |

## Hyprland, by idea

| Idea | Where |
|---|---|
| 70 protocol objects | `src/protocols/ProtocolManager.cpp`, counted as `PROTO::x = makeUnique` lines; includes its own extensions |
| Three outputs (screen, nested, headless) | `src/Compositor.cpp:353-363` |
| Covered windows aren't drawn | `src/render/pass/Pass.cpp:43-96` |
| Hidden windows are told `suspended` (hidden or on another workspace, not covered) | `src/desktop/view/window/Window.cpp:726-731`, `src/protocols/XDGShell.cpp:460` |
| A slow tick for chosen hidden windows, 15 a second | `src/render/Renderer.cpp:151-181`, `src/config/values/ConfigValues.cpp:613` |
| Hung apps: the 1.5 s timer, five misses, Terminate or Wait | `src/anr/ANRManager.cpp:24,78-134,219-221`, `ConfigValues.cpp:618-619` |
| Dialogs: centred on the parent | `src/layout/target/WindowTarget.cpp:378-383` |
| Dialogs: a modal's parent takes no focus or clicks (Wayland only), and is dimmed | `src/desktop/state/FocusState.cpp:104-107`, `src/desktop/state/ViewHitTester.cpp:56`, `ConfigValues.cpp:204,236` |
| The start workspace's token, read back from the process's environment | `src/config/supplementary/executor/Executor.cpp:153-178`, `Window.cpp:753,1199-1220`, `ConfigValues.cpp:609-610` |
| Full screen's two answers | `src/fullscreen/FullscreenTypes.hpp:31-34`, wiki `configuring/core/dispatchers.md:230-249` |
| Remembered size, by class and title, only with a rule | `src/desktop/state/FloatState.cpp`, `WindowTarget.cpp:339`, wiki `window-rules.md:172` |
| The edge while enlarging | `src/render/ElementRenderer.cpp:100-116`, `ConfigValues.cpp:684` |
| Requests and events for scripts | wiki `ipc/_index.md:15-101` |

## Our side, by gap

At `8cc419d8`.

| Gap | Where |
|---|---|
| Shown means not minimised and on this workspace | `apps/core/src/modules/linux-windows/connection.ts:368` |
| Every window opens maximised on phones and touch-only screens | `apps/core/src/shared/store/windowStore.ts:516-526` |
| × only asks | `connection.ts:487-490`; the host's `session.rs:1339` |
| System Monitor can end a process | `apps/backend/src/modules/system/system.service.ts:407` |
| A new window takes the current workspace, the top and the keyboard | `connection.ts:466-494`, `windowStore.ts:596` |
| Full screen maximises; only the maximised state is ever sent | `connection.ts:553-556`, `apps/wayland-host/src/session.rs:1326-1333,1587` |
| No parent handling for toplevels | `session.rs:1460`, the whole `XdgShellHandler` |
| Random offset of up to 100 px | `windowStore.ts:112,629-630` |
| The black edge | `apps/core/src/modules/linux-windows/LinuxWindowBody.tsx:224` |
| A drawing Linux window holds off the idle cover | `linuxWindowsStore.ts:155-162`, `apps/core/src/shared/hooks/useIdleLock.ts` |

What the vendored smithay 0.7 already has (`apps/wayland-host/vendor/smithay/src/`): `parent_changed` and `send_ping`
(`wayland/shell/xdg/mod.rs:1212,1353`), `xdg_wm_base` version 6 (`:1252`), modal dialogs (`wayland/shell/xdg/dialog.rs`),
X11 modal and parent (`xwayland/xwm/surface.rs:381,387`). For X11 pings it only defines the atom
(`xwayland/xwm/mod.rs:199`).

## Worked out, not measured

- **About 30% of a core for a covered 720p video:** 10 ms a frame
  ([research-video-in-linux-windows.md](research-video-in-linux-windows.md)) times 30 frames a second. Compositing and
  the relay come on top, and brief 202 should lower it.

## Not read, not checked

- What Firefox, Chromium or mpv do here when they ask for full screen and are only maximised.
- What a hung or frozen app does in the dev container; the gaps were read from the code, not reproduced.
- aquamarine's screen (DRM) backend, Hyprland's animations, blur, colour management, plugins and tests.
- The wiki's demo videos, and any issue, discussion or user's configuration beyond the three README images.
