# Brief 241: The Wayland host builds without cgmath

**Depends on:** nothing.

**Builder:** Sonnet: four lines in a vendored crate, its lockfile and two notes.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from the estate's dependency audit. Calls marked (planner) are Claude's. Line numbers are from that
day.

## Context

`cgmath` 0.18.0 is in `apps/wayland-host/Cargo.lock`, and `smithay` 0.7.0 is the only crate that asks for it. It is
unmaintained (RUSTSEC-2026-0196). Brief 169 let it stay because no fault was known and smithay needs it. A fault is
known now: RUSTSEC-2026-0197, undefined behaviour in `swap_columns` when both columns are the same. No fixed version
exists.

What smithay does with it:

- `src/backend/renderer/mod.rs:11` imports `cgmath::Matrix3`, and `Transform::matrix` (line 181) returns one.
- `src/backend/renderer/gles/mod.rs`, the OpenGL renderer, is the only caller of `Transform::matrix` (lines 2090 and
  2994), and the only other file that names `cgmath`.

The host asks for smithay with `default-features = false` and the features `wayland_frontend` and `xwayland`
(`Cargo.toml:18`). The OpenGL renderer belongs to `renderer_gl` and isn't compiled. So the host builds `cgmath`, and
`approx` with it, for one function that nothing in its build calls. Nothing in smithay or in the host calls
`swap_columns`.

smithay is already a vendored copy with one change, for X11 pastes (`apps/wayland-host/vendor/README.md`).

## Decisions

All settled. None is open.

- **Dropped from the host's build, not accepted in writing** (planner). The owner's rule since 2026-12-24: a
  troublesome package is replaced or dropped before a finding is accepted.
- **In the vendored copy `cgmath` becomes optional and belongs to `renderer_gl`** (planner). Four places:
  `optional = true` under `[dependencies.cgmath]`, `cgmath` in the `renderer_gl` list in the form the file's other
  optional crates have, and `#[cfg(feature = "renderer_gl")]` on the import and on `Transform::matrix`. Nothing else
  in smithay changes, and nothing in `apps/wayland-host/src/`.
- **The lockfile is the proof.** `Cargo.lock` loses `cgmath` and `approx`. `num-traits` stays: `pulseaudio` and
  `enum-primitive-derive` ask for it. No other package moves.
- **The vendored folder now has two reasons to stay.** `vendor/README.md` says so: before the folder goes, look at
  whether that smithay release still asks for `cgmath` without a feature. If it does, the folder stays for this change
  or the finding is decided again.
- **What a person sees:** nothing. The check is the build, the host's tests and one Linux app window.

## Files you OWN

- `apps/wayland-host/vendor/smithay/Cargo.toml`, `apps/wayland-host/vendor/smithay/src/backend/renderer/mod.rs`
- `apps/wayland-host/Cargo.lock`, `apps/wayland-host/vendor/README.md`
- `corpus/wiki/decisions-linux-apps.md` (the decision, with brief 169's line named as replaced), `corpus/todos/`

## Files you must NOT touch

- The rest of `apps/wayland-host/vendor/smithay/`, `apps/wayland-host/src/`, `apps/wayland-host/Cargo.toml`
- `infrastructure/`, every `package.json` and `package-lock.json`

## What to do

1. Before any change, note what `cargo tree -i cgmath` prints in `apps/wayland-host/`.
2. Make the four changes. Let cargo write the lockfile again, without `cargo update`.
3. Read the lockfile's diff. Only `cgmath`, `approx` and the lines that name them may leave. If anything else moves,
   stop and report.
4. `cargo build --release --locked` and `cargo test` in the Rust image the Dockerfile names
   (`infrastructure/Dockerfile`, the `wayland-host` stage), the way brief 169 did.
5. With the new binary in the dev container, open one Wayland app and one X11 app and see each draw. Read the outcome
   of the last brief that changed the host for how it put a new binary there.
6. Write the two notes. Run the estate's audit script on this checkout if the machine has it, and say what it names.

## Acceptance

- `apps/wayland-host/Cargo.lock` names neither `cgmath` nor `approx`, and its diff holds removals only.
- `cargo tree -i cgmath` finds no package.
- `cargo build --release --locked` and `cargo test` exit 0 in the Dockerfile's Rust image.
- One Wayland app and one X11 app each open a window and draw, with the new host binary.
- `vendor/README.md` names both changes and what to look at before the folder goes.
- `npm run check` exits 0.
