---
title: Unslop imbatranimOS's UI text and look
created: 2026-12-01
status: promoted (brief 152 done, 153 in todo, 2026-12-05)
---

The findings and the reasons are in [the wiki page](../wiki/ai-tells.md). The owner approved it on 2026-12-05 with each
owner call's recommendation: [brief 152](../briefs/done/152-unslop-the-ui-text-and-look.md) built every row below and
calls 2, 3, 5 and 6, and [brief 153](../briefs/todo/153-the-add-ons-text-reaches-11-px.md) waits with call 8. Quoted strings keep the source's curly apostrophes. A row's "Today" cell
is a verbatim piece of the line cited; "Proposed" is that piece after the change. The only test that moves is the last
File Manager row.

## The words

### Shell: session, errors, tray

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/core/src/modules/auth/SessionScreens.tsx:28` | `can uncover the screen — it hides your work, it does not protect it.` | `can uncover the screen. It hides your work, it does not protect it.` | 13 |
| `apps/core/src/modules/auth/SessionScreens.tsx:29` | `Anyone at this machine can uncover the screen — it hides your work, it does not protect it.` | `Anyone at this machine can uncover the screen. It hides your work, it does not protect it.` | 13 |
| `apps/core/src/modules/auth/SessionScreens.tsx:39` | `Sign out instead` | `Log off instead` | 11 |
| `apps/core/src/lib/prefs.ts:140` | `It has been discarded — try again.` | `It has been discarded. Try again.` | 13 |
| `apps/core/src/shared/components/taskbar/Tray.tsx:136` | `Free some space — Settings › Storage shows what is using it.` | `Free some space. Settings › Storage shows what is using it.` | 13 |
| `apps/core/src/shared/components/window/AppErrorFallback.tsx:38` | `Reload the app to start it again — anything it had not saved is gone.` | `Reload the app to start it again. Anything it had not saved is gone.` | 13 |
| `apps/core/src/shared/components/notifications/NotificationPanel.tsx:80` | `"Do Not Disturb is on" : "Do Not Disturb is off"` | `"Do not disturb is on" : "Do not disturb is off"` | 17 |
| ~~`apps/core/src/shared/hooks/useWindowHotkeys.ts:136`~~ | Taken by brief 130: `Jump to workspace 1 to 4` | | 13 |
| ~~`apps/core/src/shared/hooks/useWindowHotkeys.ts:142`~~ | Taken by brief 130: `Carry the focused window to workspace 1 to 4 and follow it` | | 13 |
| `apps/core/src/modules/settings/LinuxAppsSettings.tsx:311` | `On this computer only.` | `On this machine only.` | 11 |

### Settings

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/core/src/modules/settings/Settings.tsx:85` | `Turn add-ons on or off. Disabled apps disappear from Start, search, and the desktop — their code never` | `Turn apps on or off. Disabled apps disappear from Start, search, and the desktop, and their code never` | 13, 11 |
| `apps/core/src/modules/settings/StartupSettings.tsx:51` | `These open when you sign in, in this order — the last one ends up in front.` | `These open when you sign in, in this order, and the last one ends up in front.` | 13 |
| `apps/core/src/modules/settings/StartupSettings.tsx:113` | `Turned off in Apps — skipped at startup, kept here so re-enabling restores it` | `Turned off in Apps. Skipped at startup, kept here so re-enabling restores it` | 13 |
| `apps/core/src/modules/settings/BackupSettings.tsx:151` | `Everything that makes this machine yours — your files, notes, settings and app data — in one` | `Everything that makes this machine yours: your files, notes, settings and app data, in one` | 13 |
| `apps/core/src/modules/settings/BackupSettings.tsx:246` | `Free some space first — the restore will refuse rather than fill the volume.` | `Free some space first. The restore will refuse rather than fill the volume.` | 13 |
| `apps/core/src/modules/settings/DefaultAppsSettings.tsx:49` | `Only apps that say they handle a type appear here — to open one file in` | `Only apps that say they handle a type appear here. To open one file in` | 13 |
| `apps/core/src/modules/settings/DefaultAppsSettings.tsx:50` | `right-click it in Files and choose` | `right-click it in File Manager and choose` | 11 |
| `apps/core/src/modules/settings/InstallFromUrl.tsx:125` | `Trust covers this commit only: each` | `Trust covers this commit only, so each` | 14 |
| `apps/core/src/modules/settings/MarketplaceSettings.tsx:31` | `"The request failed"` | `"No reply from the server. Try again."` | 27 |
| `apps/core/src/modules/settings/MarketplaceSettings.tsx:165` | `go with it: the downloaded source and build are deleted, and their windows close.` | `go with it. The downloaded source and build are deleted, and their windows close.` | 14 |
| `apps/core/src/modules/settings/LinuxAppsSettings.tsx:34` | `"The request failed"` | `"No reply from the server. Try again."` | 27 |
| `apps/core/src/modules/settings/UpdatesSettings.tsx:36` | `"The request failed"` | `"No reply from the server. Try again."` | 27 |
| `apps/core/src/shared/store/oldDataStore.ts:110` | `"The request failed"` | `"No reply from the server. Try again."` | 27 |
| `apps/core/src/modules/linux-windows/launchers.tsx:163` | `"The request failed."` | `"No reply from the server. Try again."` | 27 |

### Clock

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/add-ons/clock/src/tabs/Alarms.tsx:73` | `" — rings at the next time it comes round, then turns itself off"` | `". Rings at the next time it comes round, then turns itself off"` | 13 |
| `apps/add-ons/clock/src/tabs/Alarms.tsx:148` | `Snoozed — rings again at` | `Snoozed. Rings again at` | 13 |
| `apps/add-ons/clock/src/tabs/Alarms.tsx:153` | `Already rang — tick it to arm it again` | `Already rang. Tick it to arm it again` | 13 |
| `apps/add-ons/clock/src/tabs/Alarms.tsx:184` | `Alarms fire while the desktop is open — this window can be closed.` | `Alarms fire while the desktop is open, and this window can be closed.` | 13 |
| `apps/add-ons/clock/src/tabs/Alarms.tsx:185` | `alarms themselves are saved in your computer, so` | `alarms themselves are saved on this machine, so` | 11 |
| `apps/add-ons/clock/src/tabs/Timer.tsx:143` | `No timers — add one below` | `No timers. Add one below` | 13 |
| `apps/add-ons/clock/src/ClockBackground.tsx:46` | `` `${alarm.label} — ${alarm.time}` `` | `` `${alarm.label} · ${alarm.time}` `` | 13 |
| `apps/add-ons/clock/src/components/RingingBanner.tsx:21` | `` `${entry.label} — ${entry.time}` `` | `` `${entry.label} · ${entry.time}` `` | 13 |
| `apps/add-ons/clock/src/migrateLegacyClock.ts:34` | `Clock data moved into your computer` | `Clock data moved onto this machine` | 11 |
| `apps/add-ons/clock/src/legacyClockState.ts:72` | `moved out of this browser and into your computer, so` | `moved out of this browser and onto this machine, so` | 11 |

### Calendar

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/add-ons/calendar/src/Calendar.tsx:36` | `` `${start.format("MMM D")} – ${end.format("D, YYYY")}` `` | `` `${start.format("MMM D")} to ${end.format("D, YYYY")}` `` | 13 |
| `apps/add-ons/calendar/src/Calendar.tsx:39` | `` `${start.format("MMM D")} – ${end.format("MMM D, YYYY")}` `` | `` `${start.format("MMM D")} to ${end.format("MMM D, YYYY")}` `` | 13 |
| `apps/add-ons/calendar/src/Calendar.tsx:41` | `` `${start.format("MMM D, YYYY")} – ${end.format("MMM D, YYYY")}` `` | `` `${start.format("MMM D, YYYY")} to ${end.format("MMM D, YYYY")}` `` | 13 |
| `apps/add-ons/calendar/src/Calendar.tsx:315` | `" in this range — the Agenda view searches further ahead"` | `" in this range. The Agenda view searches further ahead"` | 13 |
| `apps/add-ons/calendar/src/Calendar.tsx:337` | `Reminders fire while the desktop is open — this window can be closed. Events are saved in your computer.` | `Reminders fire while the desktop is open, and this window can be closed. Events are saved on this machine.` | 13, 11 |
| `apps/add-ons/calendar/src/RecurrenceFields.tsx:93` | `Nothing picked — repeats on the start day.` | `Nothing picked, so it repeats on the start day.` | 13 |
| `apps/add-ons/calendar/src/EventDialog.tsx:341` | `— {option.hint}` | `· {option.hint}` | 13 |
| `apps/add-ons/calendar/src/migrateLegacyCalendar.ts:31` | `Calendar moved into your computer` | `Calendar moved onto this machine` | 11 |
| `apps/add-ons/calendar/src/legacyCalendarState.ts:76` | `moved out of this browser and into your computer, so` | `moved out of this browser and onto this machine, so` | 11 |

### File Manager

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| ~~`apps/add-ons/file-manager/src/FileManager.tsx:441`~~ | Taken by brief 127: the shared New prompt says `Include the extension. It decides which app opens the file.` | | 13 |
| `apps/add-ons/file-manager/src/FileManager.tsx:509` | `Failed to upload ${failed.length} file` | `Could not upload ${failed.length} file` | 11 |
| `apps/add-ons/file-manager/src/FileManager.tsx:1028` | `Failed to load directory.` | `Could not load this folder.` | 11 |
| ~~`apps/add-ons/file-manager/src/FileManager.tsx:1147`~~ | Taken by brief 127: Files' New Folder dialog went, and the shared prompt has no field label | | 17 |
| `apps/add-ons/file-manager/src/hooks/useDeleteFlow.ts:53` | `Failed to delete ${failedPaths.length} item` | `Could not delete ${failedPaths.length} item` | 11 |
| `apps/add-ons/file-manager/src/hooks/useDeleteFlow.ts:69` | `Failed to delete "${target.name}".` | `Could not delete "${target.name}".` | 11 |
| `apps/add-ons/file-manager/src/components/OpenWithDialog.tsx:60` | `Pick one — the text editor opens most things.` | `Pick one. The text editor opens most things.` | 13 |
| `apps/add-ons/file-manager/src/components/SearchBox.tsx:97` | `Searching inside files — press Enter to run` | `Searching inside files. Press Enter to run` | 13 |
| `apps/add-ons/file-manager/src/lib/searchPresentation.ts:15` | `Stopped early — first ${shown} shown.` | `Stopped early. First ${shown} shown.` | 13 |
| `apps/add-ons/file-manager/src/components/PropertiesDialog.tsx:106` | `The walk hit its bound — the real total is larger.` | `Counting stopped at its limit. The real total is larger.` | 13, 26 |
| `apps/add-ons/file-manager/src/FileManager.test.tsx:293` | `Failed to upload 1 file: two.txt.` | `Could not upload 1 file: two.txt.` | 11 (the test moves with the string) |

### Code Editor and Diff

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/add-ons/code-editor/src/CodeEditor.tsx:464` | `Include the extension — it decides the syntax highlighting.` | `Include the extension. It decides the syntax highlighting.` | 13 |
| `apps/add-ons/code-editor/src/CodeEditor.tsx:484` | `New folder — choose where` | `Choose a place for the new folder` | 13 |
| `apps/add-ons/code-editor/src/CodeEditor.tsx:695` | `` `${tab.name} — not saved yet` `` | `` `${tab.name}, not saved yet` `` | 13 |
| `apps/add-ons/code-editor/src/DiffTool.tsx:68` | `over 5 MB — the diff holds both files in memory whole; use the terminal's diff for something this size` | `over 5 MB. The diff holds both files in memory whole, so use the terminal's diff for something this size` | 13 |
| `apps/add-ons/code-editor/src/DiffTool.tsx:74` | `looks binary — a text diff of it would be garbage rather than a comparison` | `looks binary. A text diff of it would be garbage rather than a comparison` | 13 |
| `apps/add-ons/code-editor/src/DiffTool.tsx:248` | `Choose two files to compare — or select two in the File Manager` | `Choose two files to compare, or select two in the File Manager` | 13 |
| `apps/add-ons/code-editor/src/components/SearchPanel.tsx:89` | `placeholder="Find in files — press Enter"` | `placeholder="Find in files, then press Enter"` | 13 |
| `apps/add-ons/code-editor/src/components/SearchPanel.tsx:140` | `Stopped early — narrow the search or pick a folder.` | `Stopped early. Narrow the search or pick a folder.` | 13 |

### Notepad, Paint, Snipping Tool, Media, Logs

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/add-ons/notepad/src/components/NoteEditor.tsx:322` | `Save it in the same place as the document: a link can’t reach another root.` | `Save it in the same place as the document. A link can’t reach another root.` | 14 |
| `apps/add-ons/notepad/src/components/MarkdownPreview.tsx:131` | `"Task done — click to clear"` | `"Task done. Click to clear"` | 13 |
| `apps/add-ons/notepad/src/components/MarkdownPreview.tsx:131` | `"Task not done — click to complete"` | `"Task not done. Click to complete"` | 13 |
| `apps/add-ons/notepad/src/components/MarkdownPreview.tsx:154` | `"image"} — external image blocked by policy` | `"image"}, external image blocked by policy` | 13 |
| `apps/add-ons/notepad/src/components/FormatToolbar.tsx:88` | `Insert an image from this machine — or just paste or drop one` | `Insert an image from this machine, or paste or drop one` | 13, 23 |
| `apps/add-ons/paint/src/index.ts:8` | `Draw, annotate and edit images — pencil to crop, PNG and JPEG` | `Draw, annotate and edit images: pencil to crop, PNG and JPEG` | 13 |
| `apps/add-ons/paint/src/Paint.tsx:183` | `${img.naturalHeight} — Paint edits bitmaps whole and clamps at ${MAX_DIMENSION}px a side` | `${img.naturalHeight}. Paint edits bitmaps whole and clamps at ${MAX_DIMENSION}px a side` | 13 |
| `apps/add-ons/paint/src/Paint.tsx:550` | `content="Save (mod+S)"` | `content="Save (Ctrl+S)"` | 11 |
| `apps/add-ons/paint/src/Paint.tsx:556` | `content="Undo (mod+Z)"` | `content="Undo (Ctrl+Z)"` | 11 |
| `apps/add-ons/paint/src/Paint.tsx:568` | `content="Redo (mod+shift+Z)"` | `content="Redo (Ctrl+Shift+Z)"` | 11 |
| `apps/add-ons/snipping-tool/src/components/AnnotationStage.tsx:40` | `Black out (destroys the pixels — use this for secrets)` | `Black out (destroys the pixels; use this for secrets)` | 13 |
| `apps/add-ons/snipping-tool/src/components/CountdownOverlay.tsx:28` | `s — open what you need now` | `s. Open what you need now` | 13 |
| `apps/add-ons/snipping-tool/src/capture/lossy.ts:46` | `may not appear in the image — a DOM capture re-renders` | `may not appear in the image. A DOM capture re-renders` | 13 |
| `apps/add-ons/media-player/src/lib/mediaError.ts:26` | `that this browser lacks — H.265/HEVC is the usual one.` | `that this browser lacks. H.265/HEVC is the usual one.` | 13 |
| `apps/add-ons/media-player/src/lib/mediaError.ts:42` | `` `${name} — ${describeMediaError(error)}` `` | `` `${name}. ${describeMediaError(error)}` `` | 13 |
| `apps/add-ons/logs/src/lib/logFormat.ts:54` | `` `${entry.msg} — ${detail}` `` | `` `${entry.msg} · ${detail}` `` | 13 |
| `apps/add-ons/image-viewer/src/lib/encode.ts:37` | `SVG is vector — rotation stays a view setting.` | `SVG is vector, so rotation stays a view setting.` | 13 |
| `apps/add-ons/browser/src/Browser.tsx:116` | `` `${message.title} — Browser` `` | `` `${message.title} · Browser` `` | 13 |
| `apps/add-ons/repl-interpreter/src/hooks/usePtyConnection.ts:73` | `Signed out — sign in again from the desktop.` | `Signed out. Sign in again from the desktop.` | 13 |
| `apps/add-ons/repl-interpreter/src/lib/closeReason.ts:19` | `Session ended — sign in again to open a new shell.` | `Session ended. Sign in again to open a new shell.` | 13 |
| `apps/add-ons/repl-interpreter/src/Terminal.tsx:687` | `{MIN_FONT_SIZE}–{MAX_FONT_SIZE}` | `{MIN_FONT_SIZE} to {MAX_FONT_SIZE}` | 13 |
| `apps/add-ons/sticky-notes/src/DesktopNote.tsx:174` | `placeholder="Write something…"` | `placeholder="Start typing…"` | 11 |

### System Monitor and Calculator

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/add-ons/system-monitor/src/SystemMonitor.tsx:89` | `Failed to reach the system stats endpoint.` | `Could not reach the system stats.` | 11 |
| `apps/add-ons/system-monitor/src/SystemMonitor.tsx:164` | `Failed to load process list.` | `Could not load the process list.` | 11 |
| `apps/add-ons/system-monitor/src/SystemMonitor.tsx:174` | `Failed to load system identity.` | `Could not load the system identity.` | 11 |
| `apps/add-ons/system-monitor/src/components/AboutPanel.tsx:20` | `["Image Version", about.imageVersion]` | `["Image version", about.imageVersion]` | 17 |
| `apps/add-ons/system-monitor/src/components/ProcessTable.tsx:64` | `is the ImbatranimOS backend — the process serving this desktop.` | `is the ImbatranimOS backend. The process serving this desktop.` | 13 |
| `apps/add-ons/system-monitor/src/components/ProcessTable.tsx:83` | `(pid ${process.pid}) — it may belong to another user, or have already exited.` | `(pid ${process.pid}). It may belong to another user, or have already exited.` | 13 |
| `apps/add-ons/system-monitor/src/components/ProcessTable.tsx:157` | `pid ${p.pid} is the OS backend — ending it closes your session` | `pid ${p.pid} is the OS backend. Ending it closes your session` | 13 |
| `apps/add-ons/calculator/src/components/Tape.tsx:30` | `Results land here — click one to reuse it.` | `Results appear here. Click one to reuse it.` | 13, 27 |
| `apps/add-ons/calculator/src/ConverterPad.tsx:123` | `` `${u.symbol} — ${u.label}` `` | `` `${u.symbol} · ${u.label}` `` | 13 |

### Server messages that reach the screen

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/backend/src/modules/app-data/app-data.service.ts:487` | `The disk is full — free some space and try again.` | `The disk is full. Free some space and try again.` | 13 |
| `apps/backend/src/modules/files/files.service.ts:62` | `That name is taken: pick another` | `That name is taken. Pick another` | 14 |
| `apps/backend/src/modules/files/files.service.ts:120` | `The disk is full — free some space and try again.` | `The disk is full. Free some space and try again.` | 13 |
| `apps/backend/src/modules/archive/archive.service.ts:129` | `The disk is full — free some space and try again.` | `The disk is full. Free some space and try again.` | 13 |
| `apps/backend/src/modules/backup/backup.service.ts:82` | `That file is not an ImbatranimOS backup — its manifest names a different product` | `That file is not an ImbatranimOS backup. Its manifest names a different product` | 13 |
| `apps/backend/src/modules/backup/backup.service.ts:389` | `That upload has expired — choose the backup file again` | `That upload has expired. Choose the backup file again` | 13 |
| `apps/backend/src/modules/backup/backup.service.ts:610` | `That file is not an ImbatranimOS backup — it has no backup manifest` | `That file is not an ImbatranimOS backup. It has no backup manifest` | 13 |
| `apps/backend/src/modules/backup/backup.service.ts:649` | `The disk filled up while restoring — your home directory was left unchanged.` | `The disk filled up while restoring. Your home directory was left unchanged.` | 13 |
| `apps/backend/src/modules/git/git.service.ts:159` | `git is not available in this image — the Git app cannot run` | `git is not available in this image, so the Git app cannot run` | 13 |
| `apps/backend/src/modules/git/git.service.ts:163` | `too large for the Git app to show — use the Terminal for this one` | `too large for the Git app to show. Use the Terminal for this one` | 13 |
| `apps/backend/src/modules/git/git.service.ts:506` | `That hunk no longer applies — the file changed underneath it.` | `That hunk no longer applies because the file changed underneath it.` | 13 |
| `apps/backend/src/modules/git/git.service.ts:685` | `Invalid branch name — letters, digits, and - _ / . are allowed` | `Invalid branch name. Letters, digits, and - _ / . are allowed` | 13 |
| `apps/backend/src/modules/marketplace/marketplace.service.ts:403` | `is damaged: uninstall it` | `is damaged. Uninstall it` | 14 |
| `apps/backend/src/modules/marketplace/marketplace.service.ts:412` | `installed, but no longer in the catalog: uninstall it` | `installed, but no longer in the catalog. Uninstall it` | 14 |

## The look

Every row is a part the approved design did not draw, or code that drifted from its label rule
([ui-conventions.md](../wiki/ui-conventions.md), rule 14). The shell (`apps/core`) and the kit (`packages/ui`) have none.

### Settings: install notes

| File and line | Today | Fix | Rule |
|---|---|---|---|
| `apps/core/src/modules/settings/InstallFromUrl.tsx:115` | `border-error text-on-surface bg-surface-container-lowest text-label mt-3 border-l-2` | Replace `border-l-2` with `border`: a full 1 px edge in the same colour, no left stripe | Side stripe (side-tab), 2 px |
| `apps/core/src/modules/settings/InstallFromUrl.tsx:166` | `border-primary text-on-surface bg-surface-container-lowest text-label mt-3 border-l-2` | Replace `border-l-2` with `border`: a full 1 px edge in the same colour, no left stripe | Side stripe (side-tab), 2 px |

### Clock and Calendar labels

| File and line | Today | Fix | Rule |
|---|---|---|---|
| `apps/add-ons/clock/src/tabs/Alarms.tsx:177` | `text-label font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/clock/src/tabs/ClockTab.tsx:85` | `text-label font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/calendar/src/RecurrenceFields.tsx:64` | `text-label font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/calendar/src/EventDialog.tsx:270` | `text-label font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/calendar/src/EventDialog.tsx:307` | `text-label font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/calendar/src/EventDialog.tsx:321` | `text-label flex items-center gap-1 font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |

### System Monitor, File Manager, Media Player, Sticky Notes labels

| File and line | Today | Fix | Rule |
|---|---|---|---|
| `apps/add-ons/file-manager/src/components/PropertiesDialog.tsx:33` | `shrink-0 font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/system-monitor/src/components/AboutPanel.tsx:30` | `text-tiny font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase` and use `text-label` for `text-tiny`: sentence case, untracked, 11 px | All-caps tracked label, against rule 14 |
| `apps/add-ons/system-monitor/src/SystemMonitor.tsx:186` | `text-tiny font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase` and use `text-label` for `text-tiny`: sentence case, untracked, 11 px | All-caps tracked label, against rule 14 |
| `apps/add-ons/system-monitor/src/components/Gauge.tsx:15` | `text-label font-semibold tracking-wider uppercase` | Drop `tracking-wider uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/media-player/src/components/Playlist.tsx:21` | `text-label font-semibold tracking-wide uppercase` | Drop `tracking-wide uppercase`; the text is already sentence case | All-caps tracked label, against rule 14 |
| `apps/add-ons/sticky-notes/src/StickyNotes.tsx:141` | `text-tiny tracking-wider uppercase` | Drop `tracking-wider uppercase` and use `text-label` for `text-tiny`: sentence case, untracked, 11 px | All-caps tracked label, against rule 14 |
