---
title: What the briefs of 2026-12-28 left
created: 2026-12-28
status: promoted
tags: [media-player, terminal, marketplace, archive, linux-apps, file-manager, notepad, tests]
---

# What the briefs of 2026-12-28 left

Sorted on 2026-12-29 against that day's code and promoted to [brief 336](../briefs/done/336-two-dots-in-the-save-dialog-go-up.md), [brief 337](../briefs/done/337-the-blocked-playback-line-goes-on-play.md), [brief 338](../briefs/done/338-a-film-matches-both-codes-of-a-language.md), [brief 339](../briefs/todo/339-a-notes-first-picture-needs-no-dialog.md), [brief 340](../briefs/done/340-an-open-terminal-follows-the-desktops-mode.md), [brief 341](../briefs/done/341-fast-typing-counts-in-palette-and-start.md), [brief 342](../briefs/todo/342-linux-apps-take-every-letter.md), [brief 343](../briefs/done/343-compress-names-a-read-only-folder.md), [brief 344](../briefs/done/344-files-says-that-a-pasted-name-is-taken.md), [brief 345](../briefs/done/345-a-new-window-shows-at-once.md), [brief 346](../briefs/todo/346-the-server-ends-within-seconds.md), [brief 347](../briefs/done/347-a-restored-file-keeps-its-mode.md), [brief 348](../briefs/todo/348-signed-out-pages-stop-asking-for-linux-windows.md), [brief 349](../briefs/todo/349-clear-asks-nothing-a-failed-install-says-why.md), [brief 350](../briefs/blocked/350-settings-rows-say-what-installs-failed-or-stopped.md) (waits for its drawing), [brief 351](../briefs/blocked/351-a-long-name-keeps-files-toolbar-and-columns.md) (waits for its drawing), [brief 352](../briefs/blocked/352-three-narrow-bars-keep-words-and-buttons.md) (waits for its drawing), [brief 353](../briefs/todo/353-browser-tests-run-side-by-side.md), [brief 354](../briefs/todo/354-a-full-marketplace-page-gets-room-again.md), [brief 362](../briefs/todo/362-an-app-is-in-start-after-its-install.md). Four lines needed no brief: the licences page and libX11's compose table (the table is compiled into the host with its notice, and that page is about the web files); a film that names only its colour matrix (decided by brief 330); the queue's last row at 390 px (the queue scrolls by itself, as approved in brief 334); the lint warning on `process.env` in `toolkit-icons.ts` (one of the warnings `decisions-house-style.md` accepts for now).

Noticed by the builders of briefs 295, 298, 301, 302, 304 to 313, 326, 327, 329 to 332, 334 and 335, and not
touched by them. None of it blocks those briefs. Each line says whether it was seen or only read in the code.

**For the owner to say**

- **`../` typed in the save dialog at the top of a place** answers 'There is no folder ".." here.' (brief 302,
  `handleSave` in the file picker). True, and odd to read. Other words, or leave it.
- **Does the licences page need a line for libX11's compose table?** Brief 306's `accents.compose` is made from it and
  carries the licence at its head; the page of brief 303 doesn't name it.

**What a person can meet**

- **Media Player: "Playback was blocked by the browser. Press play to start." stays** after Play is pressed
  (`apps/add-ons/media-player/src/components/TrackStage.tsx:309`). Read by two builders, not run.
- **Media Player: two kinds of apostrophe.** `apps/add-ons/media-player/src/lib/mediaError.ts:13` and `:15` write
  "can’t" with a curly one, the sentences of briefs 331 and 332 with a straight one. One gives way.
- **Media Player: `ron` and `rum` count as two languages** when the next playable sound track is chosen (brief 331).
- **Media Player: a film that names only its colour matrix** still gets other colours than `<video>` gives it
  (brief 330 covers the film that names nothing).
- **Notepad: a note without an `assets/` folder** still opens the save dialog for its first picture after a reload
  (`apps/add-ons/notepad/src/components/NoteEditor.tsx:506`). Brief 335 mended the note that has the folder.
- **Terminal: an open Terminal keeps its old ground when the mode changes**, a dark text area in a light desktop and
  the reverse (`apps/add-ons/repl-interpreter/src/Terminal.tsx:287` with `apps/core/src/App.tsx:42`). Seen in brief
  329's walk.
- **Terminal at 390 px with the search field open and Reconnect shown:** the sentence has no width and the search's
  close button is off the screen (`Terminal.tsx:658`). Seen.
- **Command palette: Enter within 80 ms of typing** acts on the list from before the last letter. Seen in a test of
  brief 304.
- **Start and the palette: an open page still lists the launcher of an app that an API call removed**
  (`apps/core/src/shared/commands/filesSource.ts`). A reload drops it.
- **Nothing sets a language for Linux apps,** so an xterm started from the desktop works in Latin-1: it shows `#` for
  `ă` and drops `ș` and `€`, typed or pasted. `infrastructure/Dockerfile:130` sets `LOCALE_ARCHIVE` and no `LANG`, and
  `apps/backend/src/modules/marketplace/marketplace.service.ts:208` only passes `LANG` and `LC_ALL` through. With
  `LC_ALL=C.UTF-8` xterm takes every letter. Seen by the builders of briefs 306 and 311.
- **Text already held when Xwayland starts is still offered to X11 apps as `STRING`,** whatever its letters
  (`apps/wayland-host/src/session/x11.rs:187`). Brief 311's rule covers the text set after that.
- **Keys typed right after Start opens don't reach its search field** on a slow first load. Seen twice under heavy load
  in brief 313's walk; it may be the walk's timing.
- **Archive: making an archive in a read-only folder** ends as the system's raw error
  (`apps/backend/src/modules/archive/archive.service.ts:1399`, the `mkdir` and the write after it). Brief 298 gave
  Extract its sentence. Read, not run.
- **Archive: a chosen folder that is a link** is named by the link for a zip and by its target for a single file. No
  test holds either.
- **Marketplace: "Server stopped" replaces a failure's text**, so Dismiss can stand beside a line that doesn't name the
  failure (`MarketplaceSettings.tsx`). The sketch of brief 326 shows the same.
- **Marketplace: a failed first install of a catalog app that has since left the catalog** is listed nowhere, and its
  kept row stays (`list` in `marketplace.service.ts`). Read only.
- **Files: an upload to a path below a plain file answers 500**, where an app without a grant should get 403.
- **Files' window was still invisible (opacity 0) about three seconds after opening**, once on each build, on a busy
  laptop.
- **The server had not ended 150 seconds after SIGTERM** while an open page polled a running install every two seconds
  (`MarketplaceSettings.tsx:81`), and logged "The database connection is not open" (`apps/backend/src/main.ts:39`). Its
  other four stops took 1.5 to 9 seconds. The cause wasn't looked for.

**Tests and pages**

- `apps/core/playwright.config.ts` keeps its session in the system's temp folder, so two runs on one machine overwrite
  each other's. A folder of its own for each run would end that.
- `closeWindows` in `apps/core/e2e/desktop.ts:59` hangs on a phone when two windows are open.
- `marketplace.replay.spec.ts`: a reinstall fails before it reaches the server's stop, because the stand-in fetch writes
  no manifest.
- `corpus/wiki/decisions-marketplace.md` is at its 200 lines.
- `corpus/wiki/decisions-sessions-and-weight.md:76` says of brief 322 that "the pictures beside a note work again".
  Probably wrong: Notepad draws them by their bare address (`MarkdownPreview.tsx:142`, `packages/ui/src/system.ts:27`).
  Not tried on the code before 322.
- `toolkit-icons.ts:132` has an old lint warning on `process.env`, and `writeIconTheme` writes the button layout too,
  so its name is too small.
- No test covers the guard for override-redirect windows in `x11_ask_full_screen`
  (`apps/wayland-host/src/session/x11.rs:396`): of brief 313's breaks it is the one nothing noticed.

**What a walk of the built image found (2026-12-29)**

A browser walk of the production image at 1280 and 390 px, light mode, after the day's briefs. Nothing it met stops
ordinary use, and all of it is older than those briefs. Each line was seen.

- **Files: a long name on the clipboard pushes the toolbar out of the window.** The Paste button shows the whole name
  (`apps/add-ons/file-manager/src/FileManager.tsx:973`), so Trash, Refresh, the hidden-files switch, the view and the
  preview leave the window until something else is copied. Seen at 1280 with a name of 200 letters.
- **Files: a paste where the name already exists gives no reason.** The line says only 'Could not paste "..."', while
  the server answers "Destination already exists" (`pasteFailureMessage`, `apps/add-ons/file-manager/src/lib/pasteBatch.ts`).
- **Files: in the details view one very long name pushes Size and Modified out of sight.**
- **Notepad: the status line is cut at 390 px.** "Ln 1, Col 1", "7 lines" and "wrap on" break into two rows inside
  a bar of one row (`apps/add-ons/notepad/src/components/NoteEditor.tsx`, the `h-6` bar at its foot).
- **Marketplace: Clear on a group whose install failed and that was never installed asks "Uninstall Accessories?"**
  and says that its apps go and their windows close (`uninstall` in
  `apps/core/src/modules/settings/MarketplaceSettings.tsx`). Nothing is installed, so the question is the wrong one.
- **Marketplace: a failed install from the catalog shows the git command and "exited with 128"** when the source's
  server can't be reached. An install from a URL says that plainly.
- **Marketplace: while a Linux app installs, its row only goes grey;** the line "Installing" wasn't on the screen.
- **Media Player: in a small window the volume knob touches the Fullscreen icon,** and at 390 px the queue's last row
  looked half cut (seen once, not scrolled to again).
- **A restore takes the group's write bit off a file** (664 became 644).
- **A page that a restore signed out keeps asking for its Linux windows** behind the sign-in screen, about once
  every 33 seconds, with a warning in the server's log each time.

Not walked: dark mode, a failed install from a URL and its damaged record (brief 327) in the browser, and a changed
playback speed.

Done when each line is mended, turned into a brief, or struck with its reason.
