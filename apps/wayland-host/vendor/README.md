# Vendored crates

## smithay

`smithay/` is smithay 0.7.0 as published on crates.io (upstream commit
`a166cf4c94b5aedc332a65aa1dd753e8148829c3`), with four changes.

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
3. **An app that wants to be full screen before its window shows**
   (2026-12-28), in `src/xwayland/xwm/surface.rs` (`read_fullscreen_wish`)
   and one call in `mod.rs`, where the window manager takes a `MapRequest`.
   An app says so by writing `_NET_WM_STATE` before it maps its window, and
   smithay never read that property. Now it reads it once each time the app
   asks to map the window, and keeps the full-screen state it finds, or that
   there is none. From then on the property is the window manager's, as
   before. Only full screen is read, no other state.
4. **A paste that is over leaves the list** (2026-12-28), in
   `src/xwayland/xwm/mod.rs`, in the callback that reads the pasted text:
   an outgoing selection transfer that didn't become incremental is taken
   off `outgoing` once it is read. Before, it stayed there, and at the same
   window's next paste the window manager refused it once more, ahead of the
   new answer. xterm and Java go by the time in the answer and ignored that.
   Tk and Emacs took it for the new answer, asked for a poorer type, and got
   broken letters. An incremental transfer still leaves the list when its
   last piece is taken.

Removed from the published crate: its CI workflow, `Cargo.lock`,
`.gitignore`, `Cargo.toml.orig` and the registry's marker files. Nothing
else differs.

Before you drop the directory and the `[patch.crates-io]` entry in
`../Cargo.toml` for a newer smithay release, look at all four:

- Does it select `PropertyChange` on the requestor for INCR transfers?
  smithay master still lacked it on 2026-11-09.
- Does it still ask for `cgmath` without a feature? If it does, keep the
  directory for the second change, or decide the finding again.
- Does it read `_NET_WM_STATE` when a window asks to be mapped?
  `tests/x11.rs` fails without it.
- Does a finished transfer leave `outgoing`? The newest release, 0.7.1
  (2026-12-16), still keeps it. smithay master takes it off (`907cdaa7`,
  seen 2026-12-28). `tests/x11.rs` fails without it.
