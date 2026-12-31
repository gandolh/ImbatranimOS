---
title: What the later briefs of 2026-12-30 left
created: 2026-12-31
status: open
tags: [linux-windows, video, restore, files, marketplace, tests]
---

# What the later briefs of 2026-12-30 left

Twenty-two briefs were built or measured on 2026-12-30 and 31, after those of
[the first list](what-the-briefs-of-2026-12-30-left.md). Their builders, and two auditors, noticed these and left them,
because no brief named them. The named lines were looked up again on 2026-12-31. Each says whether it was seen or read.

## Linux windows

- **A film at 30 pictures a second loses 26 to 29 in a hundred with nothing else going on.** `ensure_frame_clock` in
  `apps/wayland-host/src/main.rs` asks for the next step `TimeoutAction::ToDuration(TICK)` after the encoding, so a step
  lasts 33 ms plus its own work. A scratch build with `TimeoutAction::ToInstant(host.last_tick + TICK)` lost 1 to 5, for
  about 40% more pictures to encode, and a dragged edge came a little later beside the film (brief 317, measured). It may
  belong in [brief 223](../briefs/todo/223-the-window-in-front-may-draw-60-times-a-second.md).
- **X11 windows still wait for the step when an edge is dragged:** `configure` in `apps/wayland-host/src/session.rs`
  returns early for them (brief 317, read).
- **Damage that lies wholly outside the buffer or the crop counts as "everything",** and a crop that changes without a new
  buffer waits for the next one (`copy_from_shm`, `pixels.rs`, brief 206). It costs a compare and shows nothing wrong. Read.
- **A notification removed while the tab is offline never reaches its app.** `send` in
  `apps/core/src/modules/linux-windows/connection.ts` drops a message when the socket isn't open (brief 359, read).
- **The host fails `cargo clippy -- -D warnings`** (`cursor.rs`, `pixels.rs`, `session/x11.rs` among others) and isn't
  rustfmt clean (brief 342, seen). `cargo fmt` rewrites every file, so it wants a commit of its own.

## Files, archives and restores

- **A stop while a restore deletes the old files brings back what was deleted since.** The person can sign in before that
  deleting is over. When the container stops then, the next start puts back files that they had deleted in the meantime,
  and says nothing. No work is lost. A third state of the done file, "only deleting is left", would close it (audit of
  brief 363, reproduced; `discardOldFiles` in `backup.service.ts`).
- **A restore's work folder that is a link is followed out of the home,** and so is a folder mode whose way goes through a
  link (audit, reproduced; `discardOldFiles`, `closeFolder` and `undoRestore`). The server and the shell are the same user,
  so nobody gains a right by it.
- **Compress can take its own unfinished archive in** when the folder it packs is the one it writes to (`compress` in
  `archive.service.ts`). `backup.live-home.spec.ts`, "is an archive made in Files", then fails: 3 of 12 runs on a busy
  machine. Seen.
- **A save that a stop cuts leaves its hidden `.<name>.imbatranim-<uuid>.part`,** and nothing sweeps it
  (`files.service.ts:72`, brief 346). The old file stays whole. Read.
- **GNU tar 1.35 accepts a header whose date is past what it can print.** With it, `backup.links.spec.ts`, "can't show less
  than it holds", fails on Ubuntu. The image has busybox tar and isn't touched by it. Seen.
- **The save dialog lists dot folders** such as `.imbatranim` in the home (`FilePicker.tsx`, brief 336, seen).

- **The Trash says only "Could not restore that item."** and not the server's reason
  (`apps/add-ons/file-manager/src/components/TrashDialog.tsx:37`, read). Since 1.917.0 there is one more such reason.

## Marketplace

- **Save in the unsaved-work question fails after an uninstall:** the app has no identity by then and gets a 403. The text
  stays in the window and can be copied out (brief 362, seen). The question of a minimised window isn't seen until the
  window is opened, and Start's search doesn't look again when an app arrives while a word is typed.
- **After a restart a failed install forgets why it failed** and reads "The server restarted before this was installed"
  (`failCutOffInstalls` in `marketplace.service.ts`, brief 349, read).
- **An install behind a proxy with its own certificate fails:** a build's environment (`PASSED_THROUGH`,
  `marketplace.service.ts:209`) has no `NODE_EXTRA_CA_CERTS` (brief 367, seen).
- **Git's refusal of a subfolder tells the person to pick it in the dialog, which they just did** (brief 367, seen).
  imbatranim-apps' todo `git-what-the-compare-brief-left` can be answered from that brief's outcome.

## Dialogs on a low screen

- **The calendar's event dialog hides its buttons behind the taskbar in a low window:** `max-h-[80vh]` in
  `apps/add-ons/calendar/src/EventDialog.tsx:201` replaces the kit's cap (brief 366, seen).
- **The kit's cap leaves no usable body on a low touch screen** (`packages/ui/src/components/Dialog.tsx:62`, brief 366,
  worked out).

## Tests

- **`listen-address.e2e-spec.ts` takes Nest's "successfully started" for a listening port,** which comes a moment later.
  On a busy machine it gets a refused connection. Wait for the port.
- **The Media Player's "is at its second after a reload" fails on a busy machine,** before these briefs too.
- **A folder named by `OS_E2E_DIR` that doesn't exist is made readable by others,** with a session in it (`globalSetup.ts`,
  brief 353, read).
- **`marketplace.replay.spec.ts` logs "The database connection is not open"** about 20 times while it passes (brief 353).

## Words in the corpus

- [url-apps-install-natively-once-trusted.md](url-apps-install-natively-once-trusted.md), line 19, links the page where the
  decision on URL apps no longer is, and [research-remote-ui-rendering.md](../wiki/research-remote-ui-rendering.md) still
  has them in a sandboxed frame (brief 354).
