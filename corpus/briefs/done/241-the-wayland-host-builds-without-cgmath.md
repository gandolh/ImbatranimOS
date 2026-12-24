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

## Outcome (2026-12-24)

Built, 1.744.0. The host's build has no `cgmath` and no `approx` any more.

**The claim held.** Before the change `cargo tree -i cgmath` printed `cgmath v0.18.0`, then smithay, then the host, and
nothing else. smithay's features in that build have no `renderer_gl`. In smithay only `renderer/mod.rs` and
`renderer/gles/mod.rs` name `cgmath`, and only the second calls `Transform::matrix`.

**The four changes**, in `apps/wayland-host/vendor/smithay/`: `"cgmath"` in the `renderer_gl` list (`Cargo.toml:120`),
`optional = true` (`Cargo.toml:238`), and `#[cfg(feature = "renderer_gl")]` on the import and on `Transform::matrix`
(`src/backend/renderer/mod.rs:11` and `:181`).

**After:**

- `cargo tree -i cgmath` and `-i approx` find no package. `num-traits` stays, for `pulseaudio` and
  `enum-primitive-derive`.
- `Cargo.lock` lost 20 lines and gained none: the two packages, and `cgmath` in smithay's list. Cargo wrote it offline,
  so no version could move.
- The binary is 3,924,512 bytes before and after. The two files differ.
- smithay alone, with `renderer_gl` on, still compiles and has `cgmath` again (`cargo check` on a copy).
- The estate's audit script gave two findings for the old lockfile, RUSTSEC-2026-0196 and RUSTSEC-2026-0197, and gives
  none for the checkout now. It lists `dompurify`, accepted in writing, and asks to check better-sqlite3's own SQLite
  by hand.

**The walk**, in the dev container: a scratch backend with `WAYLAND_HOST_BIN` naming the new binary, so the container's
own host stayed. Mousepad from Start's route is a Wayland window, and Mousepad with `GDK_BACKEND=x11` and no
`WAYLAND_DISPLAY` is an X11 one, through Xwayland. Each opened a file, took typed text, drew its File menu, saved and
closed.

**Different from the brief:** nothing in the code. The comment above `[patch.crates-io]` in
`apps/wayland-host/Cargo.toml` still speaks of one fix, because that file was not to be touched; it points to
`vendor/README.md`, which has both.

**Checks run:** `cargo build --release --locked` (exit 0) and `cargo test` (exit 0, 113 passed: 110 unit, 3
integration) in `rust:1.97-alpine3.24`, `npm run check` in the dev container, in a folder of our own
with a fresh `npm ci` (exit 0, no test from the cache; backend 2228 tests, its e2e 254), `bash corpus/lint.sh`
(exit 0). **Checks skipped:** the image build, the controller's step: a Linux app has to open in it. **Owner steps:**
from the vps-deploy checkout, `node cli.ts imbatranim-os all`; Linux apps that are open close when the container is
replaced.
