# Brief 211: An app opens where you started it

**Depends on:** nothing. Not beside 202, 203, 206, 209, 210 or 212, which change the same host files, nor beside 208, 213
or 214, which change the same window files.

**Builder:** Opus: one launch followed through the tab, the backend and the host.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the Hyprland research](../../wiki/research-hyprland.md), after the owner asked for its briefs.
Calls marked (planner) are Claude's. Line numbers are from that day.

## Context

A big Linux app takes seconds to open here. Start GIMP on workspace 2, go back to 1 and type, and GIMP opens on 1, on top,
and takes the keyboard in the middle of a word. A new window goes to whatever workspace is active when it arrives
(`openWindow`, `windowStore.ts:596`).

Hyprland gives each launch a token through the environment and puts the window on the workspace it was started from. The
standard one is `XDG_ACTIVATION_TOKEN`, with `DESKTOP_STARTUP_ID` for X11 apps.

## Decisions

All settled. None is open.

- **The tab makes a launch id** and remembers it with the app, the workspace and the time. The launch request carries it,
  the backend sets both variables to it, and the host reads it back from the environment of the window's process and sends
  it as `launch` on `toplevel_created`.
- **When no id comes back** (planner), a launch of the same app id that still waits is taken. A second Firefox window comes
  from the copy that already runs, whose environment has the first launch's id, so this case is common.
- **A launch waits 60 s and serves every window of its app in that time** (planner), so a splash screen doesn't use it up.
  After that, and for an app started from a terminal, a window opens as today.
- **It opens on the workspace it was started from, without switching to it.**
- **It doesn't take the keyboard from someone who is typing.** If the owner pressed a key or a button in another window
  since the launch, the new window opens just behind the top one and asks for attention. Otherwise it opens on top, as
  today.
- **Opening behind is one store update** (planner), a `behind` option of `openWindow`. Two updates would make the focus
  jump to the new window and back.
- **The workspace pips show attention.** The taskbar lists only the current workspace, so a window that waits on another one
  has no other sign. The mark is the taskbar button's: the filled colour, the same two pulses, and the words in the label.
  The one-button version for phones and touch screens marks the button and the row in its menu.

## Files you OWN

- `apps/wayland-host/src/`: `session.rs`, `protocol.rs`; `PROTOCOL.md`; `protocol-fixtures/`; an end-to-end test
- `apps/backend/src/modules/wayland/wayland.protocol.ts`; `apps/backend/src/modules/linux-apps/` (the launch request and
  the two variables), with their specs
- `apps/core/src/modules/linux-windows/` and `launchers.tsx`; `windowStore.ts`; `WorkspacePips.tsx`
- `corpus/wiki/status-linux-apps-layer.md`, `corpus/wiki/decisions-linux-apps-built.md`, `corpus/log.md`

## Files you must NOT touch

- `vendor/smithay/`. How the desktop's own apps open: they are there at once.
- The rule that only the owner raises windows. A token never raises one here.

## What to do

1. The protocol in one commit, its four places together: `launch`, a string, empty when unknown.
2. The backend: the id in the request, checked as 8 to 64 letters, digits and dashes, and set in the environment of that one
   start.
3. The host: read `/proc/<pid>/environ` once, when the window is first announced. For an X11 window ask `startup_id()`
   first, which the app may have set on the window itself. A process that is gone or not readable gives an empty string.
4. The tab: the record of launches, tests first (id, app id, neither, 60 s passed, two launches of one app from two
   workspaces). Then the workspace, `behind` and the pips.

## Acceptance

- The end-to-end test: a client started with the variable has its `launch`, one without it has an empty string.
- In the dev container: start GIMP on workspace 2, go to 1 and type in Notepad until it opens. Every letter lands in
  Notepad, GIMP is on 2, and pip 2 shows it. Then start Firefox twice, from two workspaces, with one copy running.
- Started and waited for, an app opens on top with the keyboard, as today.
- The host's `cargo test --locked` and `npm run check` exit 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built, 1.829.0. A Linux app opens on the workspace it was started from and leaves the keyboard with someone who is typing. Ready for deploy (`server`).

- **How it works** is on [the decisions page](../../wiki/decisions-linux-apps-built.md#a-linux-app-opens-on-the-workspace-it-was-started-from), in
  [the layer's status](../../wiki/status-linux-apps-layer.md#later-an-app-opens-where-it-was-started-2026-12-27) and in the host's `PROTOCOL.md`.
- **"On top with the keyboard, as today" wasn't so today.** A Linux app started from Start opened on top, and the keyboard stayed on the Start button:
  a space typed for the app opened Start again. A window that was waited for now takes the keyboard. One nobody started from the desktop is as before.
- **An older start's id** counts only when no start of the same app still waits, so the second Firefox opens where the second one was started.
- **A program started inside another** (from a terminal) carries that one's id, and doesn't count as its window unless the app or the process is the same.
- **What counts as a press elsewhere:** a key or a button in any window the start didn't bring. A press on the taskbar, a modifier alone and a desktop
  shortcut don't. A click into a frame counts, since the page sees its focus go there.
- **Walked in the dev container** at 1280x800: foot behind a five-second wait, GIMP, and Mousepad as an X11 app, each started on workspace 2 while the
  owner types in Notepad on 1. Every letter landed (203 of 203 over GIMP's splash and main window), the app was on 2 and pip 2 showed it. Firefox twice from 3 and 4,
  the second from the running copy, opened on 3 and on 4. Started from Start and waited for, foot took what was typed. At 390x844 the one button and its
  menu's row had the mark. Light and dark.
- **The pip's fill** is the task button's, as decided, and that is also the current workspace's. The border's colour tells them apart once the pulses end.
- **Tests:** two end-to-end cases and three unit cases in the host, thirteen in the tab, two in the backend. Twenty-one rules were broken once. Two were seen by no
  test at first, and their tests were put right.
