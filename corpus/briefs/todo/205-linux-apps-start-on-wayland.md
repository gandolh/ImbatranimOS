# Brief 205: Linux apps start on Wayland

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
