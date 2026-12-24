# Vendored crates

## smithay

`smithay/` is smithay 0.7.0 as published on crates.io (upstream commit
`a166cf4c94b5aedc332a65aa1dd753e8148829c3`), with two changes.

1. **X11 pastes over 64 KiB** (2026-11-09), in `src/xwayland/xwm/mod.rs`:
   when an outgoing selection transfer becomes incremental (INCR, over
   64 KiB), the window manager first adds `PropertyChange` to its event mask
   on the requestor window (`watch_requestor_properties`). Before, it saw the
   requestor's property deletes only on windows it manages, so a paste into
   an app that asks from a child window (xterm's VT100 widget) stalled after
   the first chunk. A requestor window that is already gone aborts the
   transfer.
2. **No `cgmath` without the OpenGL renderer** (2026-12-24): `cgmath` is
   optional and belongs to the `renderer_gl` feature (`Cargo.toml`, two
   lines), and its import and `Transform::matrix`, which only that renderer
   calls, are compiled with the feature
   (`src/backend/renderer/mod.rs`, two `#[cfg]` lines). The host doesn't turn
   `renderer_gl` on, so `cgmath` and the `approx` it brings are out of its
   build and its lockfile. `cgmath` is unmaintained (RUSTSEC-2026-0196) and
   its `swap_columns` has undefined behaviour (RUSTSEC-2026-0197), with no
   fixed version.

Removed from the published crate: its CI workflow, `Cargo.lock`,
`.gitignore`, `Cargo.toml.orig` and the registry's marker files. Nothing
else differs.

Before you drop the directory and the `[patch.crates-io]` entry in
`../Cargo.toml` for a newer smithay release, look at both:

- Does it select `PropertyChange` on the requestor for INCR transfers?
  smithay master still lacked it on 2026-11-09.
- Does it still ask for `cgmath` without a feature? If it does, keep the
  directory for the second change, or decide the finding again.
