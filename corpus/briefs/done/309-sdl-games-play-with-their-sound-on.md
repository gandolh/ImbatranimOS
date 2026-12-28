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

## Outcome (2026-12-28)

Built, with two deviations. Ready for deploy (`server`). There were two faults, one behind the other.

- **The crash is the missing source.** SDL copies the name of the default source without a look at whether there is one, as the brief
  suspected. The server now names the monitor of its sink, `tab.monitor`, in what it says about itself and about the sink. It answers a client that asks for that
  source by name or index, and the answer says whose monitor it is. Recording is still refused.
- **The silence came after that.** Tux Paint started and played nothing. An SDL game writes more than it was asked for. PulseAudio's library keeps
  that surplus and takes it off its next writes, and the host forgot it. After the stream ran dry once, both waited for each other for good.
  The host now counts below zero, as PulseAudio does.

**Deviations**

- **`stream.rs` changed though no backtrace pointed there,** by the controller's decision. The brief kept that file shut against a guess. A trace
  of what Tux Paint and the server told each other showed the cause, and the games can't be heard without this change.
- **The list of sources stays empty,** where the brief wanted the monitor in it. With the monitor listed, Firefox showed a page an audio input
  and waited for permission to use it, instead of saying that there is no microphone. SDL needs only the name.

| A minute each, started from Start | Before | With the crash repaired | With both |
|---|---|---|---|
| LTris2 | ends at its start | open, 0 sound packets | open, 330 |
| SDLPoP | ends at its start | open, 146 | open, 290 |
| Tux Paint | ends at its start | open, 0 | open, 113 |

LTris2 and Tux Paint sound only when something is clicked, so their numbers differ from run to run: 80 for LTris2 in another run with the crash
repaired, and 21 in another with both.

- **Firefox** plays a page's tone at 50 sound packets a second over 20 seconds, with the first change alone and with both. That is every packet there can be,
  since one holds 20 ms. A page that asks for a microphone gets `NotFoundError`, and its list of devices is empty.
- **Tests:** five in `pulse.rs` for the source, and one in `stream.rs` for a client that writes more than it was asked for. That one failed on the code from before
  ("silent from round 4"). The older tests of `src/sound/` pass unchanged. The host's `cargo test --locked` exits 0.
