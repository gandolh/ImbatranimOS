# Brief 342: Linux apps take every letter from their first second

**Depends on:** none

**Builder:** Opus: a setting that every Linux program in the image reads, and the X11 clipboard.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

An xterm started from the desktop shows `#` for `ă` and drops `ș` and `€`, because nothing tells Linux apps that text
is UTF-8. And text that was copied before the first X11 app started can be pasted into it with broken letters. Both
apps will get every letter.

From the todo `what-the-briefs-of-2026-12-28-left`, three items:

- `infrastructure/Dockerfile:130` sets `LOCALE_ARCHIVE` and no `LANG`, so a glibc program starts in the "C" locale.
  Seen by the builders of briefs 306 and 311: with `LC_ALL=C.UTF-8` xterm takes every letter. Terminals and apps get
  the server's own environment (`terminalEnv` in `apps/backend/src/modules/pty/pty.constants.ts`), so the image is the
  place.
- Brief 311 offers the tab's text to X11 apps as the old type `STRING` only when Latin-1 holds every letter
  (`x11_types_for`, `apps/wayland-host/src/clipboard.rs:13`). Text that is held when Xwayland starts is still offered
  with the whole list (`apps/wayland-host/src/session/x11.rs:187`). Read in the code.
- No test covers the guard in `x11_ask_full_screen` for windows that no window manager handles, such as menus
  (`apps/wayland-host/src/session/x11.rs:396`). Of brief 313's breaks it is the one that no test noticed.

## Decisions

All settled. None is open.

- **`LANG=C.UTF-8` in the image.** It is what container images use: UTF-8 letters, English words, no regional formats,
  sorted by code point as today. So it picks no language for anybody.
- **`LANG` and not `LC_ALL`,** which would win over everything a person sets in a shell or for one app.
- **It gets a line of its own after the Nix setup in the `runtime-base` stage** (after
  `infrastructure/Dockerfile:133`), so that the long step above it stays in the build cache. The images for production
  and for development both come from that stage.
- **Text held when Xwayland starts is offered by brief 311's rule,** each selection by itself: the tab's text by its
  letters, a Wayland app's text with the whole list as today, since the host doesn't know it before a paste.
- **One function answers what an X11 app is offered for a selection.** It takes the place of `has_text_for_x11`
  (`apps/wayland-host/src/session.rs:1960`), which only this start uses.
- **The guard gets its test and no other change.**
- **The image is built once by the controller after the merge.** Until then a backend started by hand in the dev
  container with `LANG=C.UTF-8` shows the same.

## Files you OWN

- `infrastructure/Dockerfile` (the one line), `infrastructure/README.md` (the paragraph "What a Nix app gets")
- `apps/wayland-host/src/session.rs`, `apps/wayland-host/src/session/x11.rs`, `apps/wayland-host/tests/x11.rs`

## Files you must NOT touch

- `apps/wayland-host/vendor/smithay/`, `infrastructure/nix/`, `apps/backend/`, `apps/core/`

## What to do

1. Host tests in `apps/wayland-host/tests/x11.rs`, seen to fail: `ăâ` sent before the first X11 app connects is
   offered without `STRING` in both selections. `é` is offered with it.
2. The function and its use.
3. A test with an override-redirect window that asks for full screen: its state stays as it was and the tab gets no
   request. See it fail with the guard taken out.
4. The line in the image, and the README.

## Acceptance

- The host's tests that are there today pass unchanged, and `cargo test --locked` exits 0.
- In the dev container, with a backend that has `LANG=C.UTF-8`: an xterm started from Start shows `ă ș €`, typed and
  pasted. `locale` in a Terminal says `C.UTF-8`, and `LANG=ro_RO.UTF-8` set in a shell still counts there.
- With and without the setting: `ls` of a folder with capitals, digits and `ă` has the same order, Files lists the
  same `.tar.gz` with a name in `ș` the same way, and the tests of `apps/backend/src/modules/archive/` pass.
- After the merge, in the image that the controller builds: the same xterm, and `docker inspect` shows `LANG`.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as written. The image sets `LANG=C.UTF-8` after the Nix setup in `runtime-base`. Text held when Xwayland starts
is offered to X11 apps by each selection's own content: `x11_types_held` takes the place of `has_text_for_x11`. The
guard for windows that no window manager handles is unchanged and has its test, with a menu in the play X server. A
unit test in `session.rs` also covers a Wayland app's text and an X11 app's.

**Checked.** `cargo test --locked` in `apps/wayland-host` exits 0 as root and as an ordinary user, before and after. The
test for text held at the start failed before the change (`STRING` was offered for `ăâ`). The menu test failed with the
guard taken out, at the window's state and, with that line removed, at the request to the tab. Clippy and rustfmt report
nothing on these changes that the base commit doesn't. The tests of `apps/backend/src/modules/archive/` pass with
`LANG=C.UTF-8` and without it (530 each). `check:fast`, `check:conventions` and `corpus/lint.sh` were run; the full gate
is the controller's.

**Walked natively** (Chrome 1280x800, the built backend and web, the release host, Debian's xterm, foot and Xwayland,
the Romanian layout for Linux apps), not in the dev container. With `LANG=C.UTF-8` an xterm from Start showed and wrote
`ă ș €` typed, pasted with Shift+Insert, and pasted by a middle click from text copied while only foot ran. Without it
the same walk wrote broken bytes. A Terminal's `locale` said `C.UTF-8`, and `LANG=ro_RO.UTF-8` set there counted. `ls`
and busybox `ls` had the same order both ways; without the setting busybox showed `ă` and `ș` as `??`. With busybox
`tar` (Debian's, the image has Alpine's) Files' listing of a `.tar.gz` was the same both ways. With GNU `tar` it was not:
without the setting the names came out as `\310\231`, with it they were right.

**Not checked here.** The image (no base image can be pulled). Owner: build it, run `docker inspect` on it and see
`LANG=C.UTF-8` under `Config.Env`, then start xterm from Start and type and paste `ă ș €`, with its font from Nix.
Deploy step: `server`.
