---
summary: What the briefs built on 2026-12-28 changed, per area - the Media Player, Files and Notepad, Start and the palette, installs, the Terminal, Linux apps and restores - ready for deploy unless a line says otherwise
updated: 2026-12-31
---

# Status: the briefs of 2026-12-28

Ready for deploy unless a line says otherwise. The areas' older lines are in [status.md](status.md), and what the
builders noticed and left is in [one todo](../todos/what-the-briefs-of-2026-12-28-left.md).

- **Media Player** (briefs 330, 331, 332, 334): a rewrapped film that names no colours gets the ones `<video>` takes
  (BT.601 under 720 lines, BT.709 from there on, always BT.601 for VP9 and AV1); when a film's main sound can't be
  played, the first playable track in the same language is taken; a film whose only sound is DTS or Dolby TrueHD says
  so in a small notice at the top; and in a narrow window the queue is under the film and the controls wrap, so each of
  them can be reached on a phone.
- **Files, dialogs and Notepad** (briefs 295, 298, 301, 302, 305, 335): Files previews the text of `.srt` and `.vtt`;
  Extract names the folder that is read-only instead of showing the system's error with its paths, and makes nothing
  writable; a question with a very long file name wraps and keeps both buttons on the screen; the save dialog says
  when a typed folder isn't there, and saves nothing; Notepad's bar grows and wraps with its buttons on touch-only
  screens; and Notepad can attach a picture to a note again after a reload and in the next tab.
- **Start and the command palette** (briefs 304, 307): the palette lists apps first, best match on top, in Start's
  order, and both leave out the launchers that the desktop hides.
- **Installs** (briefs 326, 327): the row of a failed install shows its whole reason, and Dismiss ends it on an
  installed app; a failed install from a URL whose stored record is damaged is listed and can be cleared.
- **Terminal** (brief 329): an open Terminal has a Reconnect button after an ended sign-in and brings back the same
  shell.
- **Linux apps** (briefs 306, 308, 309, 311, 312, 313): with the Romanian layout an accent and a letter make one
  letter in GTK 4 apps too; a Linux window is announced before its first picture; SDL games start with their sound on
  and are heard; an X11 app that pastes again gets the text whole, and the tab's text is offered as `STRING` only when
  Latin-1 holds every letter; Firefox, Mousepad and other GTK 3 apps with their own title bar show Minimise and
  Maximise; and an X11 app that starts full screen fills the tab. The vendored smithay has four listed changes now
  (`apps/wayland-host/vendor/README.md`). OpenGL for Linux apps was
  [measured and not built](research-opengl-for-linux-apps-measured.md) (brief 310, done). Detail:
  [status-linux-apps-layer.md](status-linux-apps-layer.md).
- **Restores**: an undo keeps what was made or changed since beside the old files, under `newer-`, and its notice
  comes only when something was undone.
- **A dragged edge** ([brief 317](../briefs/done/317-a-linux-apps-picture-keeps-up-with-a-dragged-edge.md), closed
  2026-12-31): the picture follows sooner. Its bar for a clip beside the drag isn't met, since the host's step is 33 ms
  and its own work.
- **Rendering, measured** ([brief 201](../briefs/done/201-where-a-linux-windows-frame-spends-its-time.md), 2026-12-31). The
  host kept the memory of every video stream it ended, about 600 MiB a minute of film without Docker: fixed in 1.920.0,
  ready for deploy (`server`).
- **Still open**: [brief 333](../briefs/todo/333-an-mkv-at-4x-drops-no-more-than-its-mp4.md), whose measurement isn't taken.
