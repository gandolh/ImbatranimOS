---
summary: What the briefs built on 2026-12-27 changed, per area - windows after a reload, backups and archives, sessions, installs, docs, the tests and the build - ready for deploy unless a line says otherwise
updated: 2026-12-27
---

# Status: the briefs of 2026-12-27

Ready for deploy unless a line says otherwise. The areas' older lines are in [status.md](status.md).

- **Windows after a reload** (briefs 314, 315, 316, 318, 322, 323): a window keeps its own size through snap and
  maximise, a damaged record costs one window, Image Viewer, Media Player and Notepad have their folder again, and a
  window whose app was uninstalled closes.
- **Backups and archives** (briefs 293, 294, 296, 297): the preview of a backup with very long names takes about half
  the memory, Files lists the first 10,000 entries of a tar of any length, a restore names a full disk in the database
  step too, and of two zip entries for one path the later one is unpacked, while a file and a folder for one path are
  still refused.
- **Sessions** (briefs 319, 321, 328): a session bus ends with its session when no Wayland host can start, a
  notification sent while no tab is open waits in the bell, and a Terminal closed while its page was offline ends its
  shell once the page can say so.
- **Installs** (briefs 324, 325): the clone of an accepted install stays until it is built, and Install works on the
  failed row of an app from a URL.
- **Docs** (brief 320, done): the pages about Linux apps say what is true today.
- **The tests and the build** (briefs 299, 300, done; 303): the backend's tests leave nothing in the temp folder and
  never write into the repo or a real home, and the desktop's `licenses/` folder has the licence of every package behind
  its scripts.
