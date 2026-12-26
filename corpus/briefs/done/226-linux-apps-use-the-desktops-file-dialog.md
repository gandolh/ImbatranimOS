# Brief 226: Linux apps use the desktop's file dialog

**Depends on:** nothing. Not beside 192 or 205 (`terminalEnv`), nor 210 or 216 (the gateway and the windows).

**Builder:** Opus: a D-Bus contract on one side, a dialog in a tab that can vanish on the other.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's. Line numbers are from that day.

## Context

"Open" in Firefox shows GTK's own file window, streamed as pictures: small on a phone, unlike Files, and one more
window to place. Linux apps can ask the desktop for its dialog instead, through [the FileChooser
portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.FileChooser.html). We answer that
same bus name already, for light mode and colours (`linux-apps/dbus/settings.ts`), and the desktop has a dialog that
returns a path (`requestPick`, `apps/core/src/system/filePortal.tsx`).

## Decisions

All settled. None is open.

- **`OpenFile` and `SaveFile`,** for files and for folders. `SaveFiles`, printing and opening links stay out.
- **The dialog is ours, unchanged in look,** titled as the app asks, with the app's file types as its filter and its
  suggested name and folder.
- **Several files at once must work,** because Firefox's own window can and an upload of ten photos needs it. The
  picker learns Ctrl, Shift and a long press as Files has them, and its button counts: "Open 3 files".
- **It belongs to the app's window** (planner): it opens over it, and the app's window takes no clicks meanwhile.
- **No answer means cancelled.** The tab gone, the desktop left ([brief
  216](../todo/216-a-desktop-keeps-running-when-its-tab-goes.md)), or ten minutes: the app gets the portal's "cancelled",
  never silence. One request per app at a time, five in all.
- **The app gets a path in the home folder,** which it could read anyway. This is comfort and not a wall between apps.
- **Who uses it:** GTK 4 apps by themselves; GTK 3 apps with `GTK_USE_PORTAL=1` in `terminalEnv` and the launcher's
  environment; Firefox through one more preference in `infrastructure/nix/firefox-policies.json`,
  `widget.use-xdg-desktop-portal.file-picker` set to 1. An app that ignores all three keeps its own dialog.

## Files you OWN

- `apps/backend/src/modules/linux-apps/dbus/`: a new `file-chooser.ts` with its spec, and the shared introspection
  text
- `wayland.gateway.ts` and `wayland.protocol.ts` (one message each way), `connection.ts` in the tab
- `apps/core/src/system/filePortal.tsx`, `apps/core/src/shared/components/files/FilePicker.tsx`, with tests
- `pty.constants.ts` and the launcher's environment, `firefox-policies.json`
- `corpus/wiki/decisions-linux-apps-input-files-look.md`, `docs/architecture.md`, `corpus/log.md`

## Files you must NOT touch

- `apps/wayland-host/`, `settings.ts` beyond the shared text, the file grants of Marketplace apps

## What to do

0. Check the two GTK switches first, with one app each: that GTK 4 asks the portal by itself, and that GTK 3 does with
   `GTK_USE_PORTAL=1`. They were not confirmed from GTK's own pages when this was filed. A switch that does nothing is
   left out, and the table in step 3 says so.
1. The server side against a small client in `bus.integration.spec.ts`: the request's object path from the sender and
   its token, `Response` sent once, `Close`, a second request, a tab that leaves.
2. The picker with several files.
3. Try Firefox, GIMP, LibreOffice Writer and one GTK 4 app. Write a table of who uses ours.

## Acceptance

- In Firefox: upload three photos at once, and save a page under a new name in a new folder, at 1280x800 and 390x844.
- Closing the tab with the dialog open leaves Firefox usable when it returns.
- The table is in the wiki, with the apps that keep their own.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-26)

Built, 1.823.0. Firefox and GTK 4 apps open and save files in the desktop's own dialog. GTK 3's switch is left out, so Mousepad, GIMP and
LibreOffice keep their own file window. Ready for deploy (`server`).

- **Where things are.** `dbus/file-chooser.ts` answers the portal and holds the waiting requests, `dbus/file-types.ts` turns an app's file types
  into extensions, `session-bus.service.ts` joins them to the tab, and `linux-windows/fileDialogs.ts` opens the dialog there. The calls and the
  table are on [the decisions page](../../wiki/decisions-linux-apps-input-files-look.md#linux-apps-ask-for-files-in-the-desktops-own-dialog).
- **Step 0, GTK 4:** it asks the portal by itself (Text Editor: `OpenFile` and `SaveFile` seen on the bus).
- **Step 0, GTK 3:** `GTK_USE_PORTAL=1` is not set. From the same fresh home, today's build with and without it, no dialog open: Mousepad's window
  differs in the box from (5, 15) to (645, 89), 6,007 pixels, in light and in dark. The menu's font is smaller and the title bar has gained the
  minimise and maximise buttons. Its file window is 1106 px wide instead of 1213, for the smaller font. The same build twice without the switch
  differs by 11 pixels at most, by 2 of 255. On the new build the switch didn't bring Mousepad our dialog either.
- **Firefox, at 1280x800 and at 390x844:** three photos went up at once (Ctrl and clicks; a held finger and taps), one of them named
  `hill #2 90% ș.jpg`, and the page's server got the three files' names and sizes. Save Page As opened in Downloads with the page's title as the
  name, and `Garden 2027/beans.html` was written in a folder that wasn't there. The upload dialog closed without a file tells the page
  "cancelled", and keys go to Firefox again after a dialog.
- **The tab closed with the dialog open:** on the return Firefox had heard "cancelled" and no dialog was on the screen. It asked again, sent a
  photo and took an address typed in its bar.
- **With no dialog open the windows are the same before and after:** Mousepad, Text Editor and Firefox, light and dark, differ by at most 6
  pixels at the window's edge and the text caret, as two walks of one build do.
- **Three things differ from the brief's words.** The dialog covers the whole desktop and not the one window, as our own apps' dialogs do,
  because an app can't tell us which window asks. `wayland.protocol.ts` is unchanged: it describes the socket to the host, and the tab's messages
  aren't in it. Files' selection rules moved to the kit, so four names more are in it.
- **Left as it was:** the dialog has no New Folder button (a typed `folder/name` makes one), no choice between an app's file types, and it asks
  before it replaces a file only for a name in the folder shown, not for a typed `folder/name`.
- **Tests:** 49 rules broken one at a time, each seen by a test. One wasn't at first (several files for every app), and its test was mended. The
  server's tests were written beside its code, not before it.
- `npm run check` exits 0 (2,721 backend tests, 257 end-to-end ones, 1,281 of the shell).
