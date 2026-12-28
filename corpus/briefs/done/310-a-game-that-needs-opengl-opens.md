# Brief 310: A game that needs OpenGL opens, or we know what it would cost

**Depends on:** 309 first, or no SDL game stays open.

**Builder:** Opus: a measurement with a bar, and a second Nix profile that comes and goes.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

An app from the Linux apps pane finds no OpenGL in the container. Games that draw through it don't open, and SDL games
can't use Wayland and go through Xwayland. This brief tries Mesa's software OpenGL, and ships it only if it doesn't
cost the other apps anything.

- Seen by the builder of brief 205: SDLPoP opened no window on Wayland, and did once Nix's Mesa was named by hand
  (`__EGL_VENDOR_LIBRARY_DIRS` and `LIBGL_DRIVERS_PATH`). On X11 the same game plays without OpenGL.
- Nix's apps look for the driver at `/run/opengl-driver` (`corpus/wiki/research-rendering-plan.md:96`), which the
  image doesn't have. Mesa with LLVM is about 210 MB on Alpine
  (`corpus/wiki/research-rendering-plan-sources.md:37-38`).
- Xwayland has the same problem of size and a working answer: a profile of its own that comes with the first app that
  needs it and goes with the last (`xwaylandStep`,
  `apps/backend/src/modules/linux-apps/linux-apps.service.ts:530-545`).

## Decisions

All settled. None is open.

- **Mesa comes as Xwayland does:** in a Nix profile of its own, with the first installed app whose closure holds an
  SDL library, and gone with the last one. The updates, the clean-up and "Go back" treat it as they treat Xwayland's
  profile.
- **Apps find it through a link in the image,** `/run/opengl-driver`, which points into that profile and leads nowhere
  while the profile isn't there. No library path in the environment: a wrong one breaks other apps.
- **Software only.** The graphics chip is brief 204's question, and Vulkan stays out.
- **SDL still chooses between Wayland and X11 by itself.** No `SDL_VIDEO_DRIVER` is set, as brief 205 found.
- **The bar, written before measuring.** It ships only if all four hold, on one CPU and 1 GiB:
  - the profile adds at most 300 MB to a home that has one SDL game;
  - Neverball, an SDL game drawn with OpenGL, runs its first level at 20 pictures a second or more at 640x480;
  - Firefox and GNOME Text Editor, with Mesa there, use at most 5% more memory and open at most 5% later than without
    it. If GTK 4 moves to OpenGL by itself, `GSK_RENDERER=cairo` keeps it where it is, and is measured again;
  - SDLPoP plays at least as many pictures a second as it does through Xwayland today.
- **If one of them fails, nothing ships.** The four numbers go on a research page, and the brief closes as "measured,
  not built".
- **Stored data stays as it is:** the user's own profile isn't touched, and an install or a removal does to it what it
  does today.

## Files you OWN

- `apps/backend/src/modules/linux-apps/`: `linux-apps.service.ts`, `linux-app-updates.service.ts`,
  `linux-apps.paths.ts`, `pins.ts`, a new file beside `xwayland.ts`, and their specs
- `apps/backend/src/modules/pty/pty.constants.ts` for `GSK_RENDERER` alone, if the bar needs it
- `infrastructure/nix/` (the link)
- A new research page in `corpus/wiki/`, and a line in `corpus/wiki/decisions-linux-apps.md`

## Files you must NOT touch

- `apps/wayland-host/`, `apps/core/`

## What to do

1. By hand in the dev container, with no code: put Mesa into a scratch profile, make the link, and read the four
   numbers. Follow `corpus/wiki/how-we-measure.md`. This decides whether steps 2 and 3 happen.
2. The profile's life, tests first: the first SDL app, a second one, the last one gone, an update, a "Go back", a
   clean-up.
3. The link in the image. Then walk an install and a removal from the pane.
4. If a changed file is covered by the checked model of app installs, follow the steps of
   `.claude/skills/verify-app-installs`.

## Acceptance

- The page has the four numbers with the machine and the load, whichever way it ends.
- If it shipped: Neverball installs from the pane and opens from Start. After it is removed, the profile and its files
  in the store are gone, and `nix profile list` of the user's own profile is the same as before the install.
- If it shipped: a home with Firefox alone gets no Mesa.
- `check-models` is clean and `npm run check` exits 0. Deploy step: `server`, the owner's, when something shipped.

## Outcome (2026-12-28)

**Measured, not built.** Two of the four bars fail, so nothing ships and no code changed. The method and every run are on
[the research page](../../wiki/research-opengl-for-linux-apps-measured.md).

| Bar | Measured | Holds |
|---|---|---|
| At most 300 MB more in a home with one SDL game | 863 MB | no |
| Neverball's first level at 20 pictures a second or more | 9 to 11 in six runs | no |
| Firefox and GNOME Text Editor: 5% more memory and 5% later at most | Firefox 0.3% less and 0.6% later. The editor 3.6 times the memory and twice the time, and with `GSK_RENDERER=cairo` 0.5% less and 1.9% sooner | with that |
| SDLPoP at least as many pictures a second as today | 12 with it and without it | yes |

- **Where:** a container of its own with one CPU and 1 GiB, on a machine that other builds used too. The page has the load of the runs.
- **LLVM alone is 577 MB,** so no choice of Mesa's own drivers brings nixpkgs' package under the bar.
- **Xwayland takes OpenGL only when it starts.** With one that started before the driver was there, Neverball says "GLX is not
  supported" and opens no window.

Steps 2 to 4 didn't happen, as the brief says for this end. `bash corpus/lint.sh` is OK.
