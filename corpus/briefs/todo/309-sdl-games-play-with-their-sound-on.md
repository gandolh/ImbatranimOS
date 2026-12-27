# Brief 309: SDL games start and play with their sound on

**Depends on:** none.

**Builder:** Opus: the cause has to be found in a crash first.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Games made with SDL, such as LTris2, Tux Paint and SDLPoP, install from the Linux apps pane and end at once when they
start. They crash in SDL's own sound code, on the sound server that the desktop gives each session. With the sound
turned off they run.

Seen by the builder of brief 205: exit 139 for all three, on the build before that brief too, and
`SDL_AUDIO_DRIVER=dummy` made LTris2 and SDLPoP run. Nobody has looked for the cause.

The host is the sound server (`apps/wayland-host/src/sound/pulse.rs`), and it differs from PulseAudio in one place
that a client may not expect:

- `server_info` names no default source (`apps/wayland-host/src/sound/pulse.rs:360`), and the list of sources is empty
  (`:125`). A real PulseAudio always has one, since every sink has a monitor.
- From memory, and not checked for this brief: when SDL reads the server's information it copies the default source's
  name without a look at whether there is one.

## Decisions

All settled. None is open.

- **The crash is read first.** Nothing changes in the host until a backtrace or SDL's source names the line.
- **If the cause is the missing source, the host answers as PulseAudio does:** one source, the monitor of our sink, by
  the name PulseAudio would give it, in `server_info`, in the list, and when a client asks for it by name.
- **Recording is still refused.** `CreateRecordStream` answers `NoEntity` as today, and no app can record the
  desktop's sound.
- **The source says that it is a monitor,** with the sink's index in it, so that an app that lists microphones leaves
  it out.
- **If the cause is another one,** answer that request as PulseAudio 17 does, and write in the outcome what it was.
- **No variable that turns sound off** in the apps' environment: a silent game isn't the repair.

## Files you OWN

- `apps/wayland-host/src/sound/pulse.rs` and its tests
- `corpus/wiki/status-linux-apps-layer.md` (one line)

## Files you must NOT touch

- `apps/wayland-host/src/sound/stream.rs`, unless the backtrace points there
- `apps/backend/src/modules/pty/pty.constants.ts`

## What to do

1. In the dev container install LTris2 from the pane and start it from a Terminal. Take a backtrace of the crash with
   `gdb` from Nix, or read the source of the SDL version that nixpkgs builds. Write the line down.
2. A host test that asks what the client asked and reads the answer that crashed it. See it fail.
3. The repair, then the three games.

## Acceptance

- LTris2, SDLPoP and Tux Paint start from Start with no extra variable, stay open for a minute, and are heard in the
  tab. The report has a capture of each and the number of sound packets that came.
- Firefox plays a page's sound as before, and a page that asks for a microphone is told that there is none, as before.
- The tests of `apps/wayland-host/src/sound/` that are there today pass unchanged.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
