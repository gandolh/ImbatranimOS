> SUPERSEDED 2026-12-27, without a build: the owner left Chromium and VSCodium out of the desktop (asked about their sandbox, the answer was "Leave both out"), and this brief's Acceptance is those two apps. Firefox stays the browser and Code Editor the editor. What the walk found beside them is in briefs 309 to 313 and 320.

# Brief 205: Linux apps start on Wayland

**Was blocked by:** Chromium and VSCodium starting with a sandbox of their own, a larger shared memory folder, and their
three title bar buttons. The note at the end has the walk.

**Depends on:** none. Brief 192 changes `terminalEnv` too, so don't build them at the same time.

**Builder:** Sonnet, with a walk through real apps.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 from [the rendering plan](../../wiki/research-rendering-plan.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

The desktop offers a Linux app two displays, Wayland and X11, and never says which one it prefers.
`terminalEnv` (`apps/backend/src/modules/pty/pty.constants.ts:139`) sets `WAYLAND_DISPLAY` and `DISPLAY`, and no
`XDG_SESSION_TYPE`. Chromium 159 uses Wayland only when that variable says `wayland`, and SDL 2 tries X11 first. Those
apps then run through Xwayland, which is another process, and are drawn at scale 1, so they look soft on a sharp screen.

## Decisions

All settled. None is open.

- **Four variables, set only when `WAYLAND_DISPLAY` is** (planner), and removed when it isn't:
  `XDG_SESSION_TYPE=wayland`, `NIXOS_OZONE_WL=1` (what Nix's Chromium and VS Code wrappers read),
  `SDL_VIDEODRIVER=wayland,x11` (SDL 2) and `SDL_VIDEO_DRIVER=wayland,x11` (SDL 3).
- **X11 stays as the second choice.** `DISPLAY` is still set. An app that speaks only X11 works as today, and Xwayland is
  still installed as [decided](../../wiki/decisions-linux-apps-built.md).
- **A value the user exported wins** in their own shell, since the shell's files run after ours.
- **Nothing for Qt, GTK or Firefox:** they choose Wayland already when it is there.
- **If an app gets worse on Wayland,** leave out the variable that moved it, and say which app and why. The other
  variables ship.

## Files you OWN

- `apps/backend/src/modules/pty/pty.constants.ts` and its spec
- `apps/backend/src/modules/linux-apps/linux-apps.service.spec.ts`
- `docs/architecture.md`, `corpus/wiki/decisions-linux-apps-built.md`

## Files you must NOT touch

- `apps/wayland-host/`, `apps/core/`

## What to do

1. Before the change, install Chromium, VS Code and one small SDL game from the Linux apps pane in the dev container.
   Note for each whether Xwayland starts, its memory, and what works: typing, the clipboard both ways, menus, resize,
   full screen, an accent through the Romanian layout.
2. Set the variables, with specs for a session, no session and an invalid session.
3. Walk the same list again. Then walk Firefox, GIMP, LibreOffice and xterm once, for regressions.
4. Remove the three apps if they weren't there before.

## Acceptance

- Chromium and VS Code open with no Xwayland process running, from Start and from the Terminal. The game does too, or
  its reason is written down.
- A table of before and after for the three apps, with memory.
- xterm still opens.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Note from the first try (2026-12-26)

The walk was done and nothing was changed: by the rule above, none of the four variables can ship as things are. The
brief waits in `blocked/` for what the walk found, which is in
[What the Wayland walk found](../../todos/what-the-wayland-walk-found.md).

| Variable                                  | What it did                                                                                              |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `SDL_VIDEODRIVER` and `SDL_VIDEO_DRIVER`  | An SDL game gets no renderer or no window: SDL draws on Wayland only through OpenGL or Vulkan            |
| `NIXOS_OZONE_WL`                          | Alone it moves nothing: Chromium and VSCodium stay on X11                                                |
| `XDG_SESSION_TYPE`                        | Moves both to Wayland. Chromium gets better and worse, and VSCodium ends at its start on a sharp screen  |

**Chromium doesn't start in the container at all,** before or after, from Start or the Terminal: its sandbox needs
user namespaces or a setuid helper. The walk started it, and VSCodium, with `--no-sandbox` through wrappers of its
own, which is no way to ship. VS Code can't be installed from the pane, because it isn't in the binary cache, so
VSCodium stood in for it. The game was SDLPoP, with LTris2 beside it.

|                                          | Before                    | After, with `XDG_SESSION_TYPE` and `NIXOS_OZONE_WL`                   |
| ---------------------------------------- | ------------------------- | --------------------------------------------------------------------- |
| Chromium: Xwayland                       | starts                    | none, from Start and the Terminal                                     |
| Chromium: memory at its first page       | 1287 MB and 32 MB         | 1286 MB                                                               |
| Chromium: pasting `ăâ`                   | arrives broken            | whole                                                                 |
| Chromium: F11, a page's full screen      | full, and back            | the first press only maximises, a second is full, never back to small |
| Chromium: title bar                      | the desktop's, 3 buttons  | its own, Close alone                                                  |
| Chromium on a screen of scale 2          | soft                      | sharp                                                                 |
| VSCodium: Xwayland                       | runs                      | still starts: its keyboard module opens the X display                 |
| VSCodium: memory at its first page       | 1291 MB and 35 MB         | 1310 MB and 16 MB                                                     |
| VSCodium: paste, F11                     | paste whole, F11 nothing  | the same                                                              |
| VSCodium on a screen of scale 2          | works                     | ends at its start                                                     |
| SDLPoP                                   | X11, 21 MB and 19 MB      | the same                                                              |

The second number of a memory cell is Xwayland's. Typing, copying out, menus, resizing, `ă`, `€` and a dead key were
the same before and after in both apps. Firefox and GIMP opened without Xwayland on the changed build, and Writer and
xterm opened and took typing. A value exported in the shell's own file won: Chromium went back to X11.

VSCodium ends because the container's shared memory folder holds Docker's default of 64 MB, and it had 62 MB in it as
the app died. With `--disable-dev-shm-usage` it lived.

**What was written and tried, and is not in the repo:** one table of the names in `pty.constants.ts`, which a session
sets and no session clears, with the launcher passing them on. Five spec cases were red on today's code and passed
with it, and a value of the backend's own environment didn't win over the table.

**Before this brief is built again:** Chromium and VSCodium start with a sandbox of their own, the shared memory
folder is large enough for them, their title bars have their three buttons, and full screen is
[brief 212](../done/212-full-screen-is-full-screen.md)'s. The SDL variables wait for a game that finds OpenGL.

2026-12-27: [brief 212](../done/212-full-screen-is-full-screen.md) is built, so that wait is over. The host tells an app that it is full screen and
when that ends. What Chromium on Wayland does with F11 and a page's own button now wasn't tried, since it doesn't start in the container.

2026-12-27: closed without a build. The four variables are not set, and nothing of the first try is in the repo. The SDL games have
[brief 309](../todo/309-sdl-games-play-with-their-sound-on.md) and [brief 310](../done/310-a-game-that-needs-opengl-opens.md).
