# Brief 210: A dialog stays with its window

**Depends on:** nothing. Not beside 202, 203, 206, 209, 211 or 212, which change the same host files, nor beside 208, 213
or 214, which change the same window files.

**Builder:** Opus: the host, the protocol and the window store.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

GIMP's "Export image" or Firefox's "Save as" is a window of its own to us. It opens at the desktop's top left, has its own
taskbar button, and slides behind its app at a click, after which the app looks frozen: it waits for a dialog nobody sees.

The apps say which window a dialog belongs to (`set_parent`, X11's transient hint) and whether it blocks it (xdg-dialog's
`modal`, X11's modal state). The host drops both. Hyprland keeps a dialog above its parent, centres it and sends clicks
on the parent to it.

## Decisions

All settled. None is open.

- **The host passes on what the app says:** `toplevel_created` and `toplevel_updated` gain `parent`, a toplevel's id or
  null, and `modal`. A parent can be set, changed or go away after the window is there, so both can come in an update. A
  parent that isn't announced yet goes out as null, and an update follows.
- **It opens centred on its parent,** moved as needed to stay on the screen.
- **They stay together:** the dialog is always above its parent; raising, minimising, restoring or moving either to
  another workspace takes both. Dialogs of dialogs form a chain, and the chain moves as one.
- **One taskbar button** (planner): a dialog has none of its own, nor a row in the phone's windows list or in Alt+Tab.
  Choosing the parent there brings the dialog on top. When the dialog asks for attention, the parent's button shows it.
- **A press on the body of a window with a modal dialog goes to the dialog,** which comes forward. Without `modal` both
  work, as with a find bar.
- **The parent can still be moved by its title bar, and the dialog stays where it is** (planner). A dialog often hides
  what the owner wants to read.
- **No dimming, no shake.**
- **On a phone** a dialog opens at its own size, centred, when it fits. Otherwise it is maximised, as today.
- **When the parent goes and the dialog doesn't,** the dialog becomes an ordinary window, with its own button.
- **A dialog's close remembers no place** (added 2026-12-24, from brief 213's builder): call
  `closeWindow(id, { remember: false })`. Otherwise a dialog that closes last leaves its place for the app's next window.

## Files you OWN

- `apps/wayland-host/src/`: `session.rs`, `protocol.rs`, `stubs.rs`, `session/x11.rs`; `PROTOCOL.md`;
  `protocol-fixtures/`; a new end-to-end test in `tests/`
- `apps/backend/src/modules/wayland/wayland.protocol.ts` and its spec
- `apps/core/src/modules/linux-windows/`; `windowStore.ts`; `Window.tsx`; `Taskbar.tsx`, `WindowsSheet.tsx`,
  `WindowsButton.tsx`; `switcherModel.ts`
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/wiki/decisions-linux-apps-built.md`, `corpus/log.md`

## Files you must NOT touch

- `vendor/smithay/`. The desktop's own apps: their dialogs are drawn inside their windows already.

## What to do

1. The protocol in one commit, its four places together: `parent` and `modal`.
2. The host: `parent_changed`, `XdgDialogState` with `modal_changed`, and for X11 `is_transient_for` and `is_popup`. That last
   one reads the modal state, despite its name. Nothing tells the host when it changes, so read it when the window is
   announced and at each property it does hear of.
3. The store: `parentId` on a window, and one place that answers "this window and its dialogs, in order". Raise, hide,
   show and move go through it. Test a chain of three, a loop (an app can send one: ignore the link that closes it) and a
   parent that goes first.
4. The taskbar, the phone's list, the switcher and the attention mark.
5. The transparent cover over the parent's body while a modal dialog is open.

## Acceptance

- The end-to-end test: a window with a parent, a parent set after the window is there, a parent destroyed first, `modal`
  on and off.
- In the dev container, with GIMP's export dialog and one GTK "Save as": it opens over its app, a click on the app
  doesn't bury it, minimising the app takes it along, and the taskbar shows one button. Then the same once on a 390 px
  screen. Pictures of each, kept outside the repo.
- An app that names no parent behaves as today: the existing window tests pass unchanged.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.
