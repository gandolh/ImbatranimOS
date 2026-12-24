---
summary: Which keys a browser lets the desktop have (brief 130, 2026-12-04) — Chromium and Firefox reserve only close, new tab and window, restore and tab-cycling keys, so Ctrl+1…4 (their tab-choosing keys) jump workspaces in a normal tab; full screen with Chromium's Keyboard Lock passes Ctrl+W and Alt+Tab, and the installed app's window reserves nothing; the system's own keys (Super, Alt+Tab, Ctrl+Alt+Delete on Windows) never reach a page outside the lock; the power button never reaches a page on any system, so Ctrl+Alt+End opens the power menu; sources as read on 2026-12-02.
updated: 2026-12-24
---

# What keys reach the desktop (2026-12-04)

Brief 130 answered two of the owner's questions (2026-12-02): can the desktop catch the power key, and Ctrl plus a
digit to switch workspaces. A page sees a key only if the system and then the browser pass it on. This page records
what each lets through, so a new shortcut is chosen against it. The bindings are in
[useWindowHotkeys.ts](../../apps/core/src/shared/hooks/useWindowHotkeys.ts) and
[PowerDialog.tsx](../../apps/core/src/shared/components/power/PowerDialog.tsx); full screen is
[fullScreen.ts](../../apps/core/src/shared/components/desktop/fullScreen.ts).

## The three layers

1. **The system acts first.** Keys it takes never reach the browser: Alt+Tab and the Windows or Super key on
   Windows and Linux desktops, Cmd+Tab and Mission Control's Control+arrows on macOS, Ctrl+Alt+Delete on Windows.
   macOS's Control+1…4 reach the page only while the owner hasn't given them to Spaces.
2. **The browser keeps a short reserved list.** Chromium's `kReservedCommandIds` (`chrome/browser/ui/accelerator_table.cc`):
   close tab (Ctrl+W, Ctrl+F4), close window (Ctrl+Shift+W), new tab (Ctrl+T), new window (Ctrl+N) and the
   incognito and isolated ones, restore tab (Ctrl+Shift+T), next and previous tab (Ctrl+Tab, Ctrl+Shift+Tab,
   Ctrl+PgDn, Ctrl+PgUp) and exit. Firefox marks close, new window, new tab, restore, quit and its full-screen keys
   `reserved="true"` (`browser-sets.inc`). A reserved key never reaches the page's keydown.
3. **Everything else reaches the page first,** and a cancelled keydown (`preventDefault`) keeps it from the browser.
   The tab-choosing keys are not reserved in either browser: Chromium maps Ctrl+1…8 to `IDC_SELECT_TAB_0`…`7` and
   Ctrl+9 to the last tab, Firefox has `key_selectTab1`…`key_selectLastTab`, and neither is on the list. That is why
   Ctrl+1…4 work.

## By situation

| Situation | Ctrl+1…4 | Ctrl+W, Ctrl+T, Ctrl+Tab | Alt+Tab, Super | Ctrl+Alt+End |
|---|---|---|---|---|
| A normal tab, Chrome or Firefox | the desktop | the browser | the system | the desktop |
| Full screen, Chromium, keyboard lock granted | the desktop | the desktop | the desktop, where the system allows | the desktop |
| Full screen, Firefox or the lock refused | the desktop | the desktop (in Chromium only full screen and exit stay reserved) | the system | the desktop |
| The installed app's window (brief 125), Chromium | the desktop | the desktop: Chromium reserves nothing there | the system | the desktop |
| Safari | not checked: there is no Mac | | | |

`IsReservedCommandOrKey` in Chromium's `browser_command_controller.cc` gives the two Chromium rows: in browser full
screen only full screen and exit stay reserved, and in an installed app window nothing is.

**The Keyboard Lock API** (`navigator.keyboard.lock()`) passes the system keys the system allows, such as Alt+Tab and
Esc. It is Chromium only, works only in full screen the page started itself, and since Chrome 130 asks the user's
permission. Holding Esc for 2 s leaves full screen. The desktop menu's Full screen row asks for both; without the lock
the row still gives full screen. The row is hidden where `document.fullscreenEnabled` is false, as on an iPhone.

## Inside a Linux window

A Linux window passes every key to its app except the registered global and window-management shortcuts
([desktopKeys.ts](../../apps/core/src/modules/linux-windows/desktopKeys.ts), `isDesktopShortcut`, which reads every
binding of a row, `alsoKeys` included). So Ctrl+1…4 stay with the desktop there too, as GNOME keeps Super+1…9: a Linux
app's own Ctrl+1…4, such as LibreOffice Writer's heading styles, don't reach it. Firefox's tab keys on Linux are
Alt+1…9 and keep working.

## The power button

It never reaches a page. `KeyboardEvent` has the codes "Power", "Sleep" and "WakeUp", and Chromium maps them from
Linux's `KEY_POWER` and Windows' scan code E05E, with none on macOS (`dom_code_data.inc`). But every system acts on the
button first: Android's window manager keeps `KEYCODE_POWER` from all apps; iOS, iPadOS, ChromeOS and macOS handle it
themselves; Windows runs its power action; a Linux desktop's systemd-logind takes it unless set to ignore it. None of
the owner's devices delivers it.

So a keyboard shortcut stands in: **Ctrl+Alt+End** opens the power menu, the key remote desktops use in place of
Ctrl+Alt+Delete, which Windows keeps. Ctrl+Alt+Delete opens it too where the system passes it on, and so does a key
event whose `code` is "Power" or `key` is "Power" or "PowerOff", should a system ever send one. The menu holds Start's
Cover screen and Log off, one shared function
([sessionActions.ts](../../apps/core/src/shared/components/power/sessionActions.ts)), so Log off asks about unsaved text
from either place (2026-12-24).

## Checking a key

Playwright's key presses go to the page and skip the browser's own shortcuts, so a test can't show whether a browser
would steal a key. The owner's checks in brief 130 are the evidence: Ctrl+2 and Ctrl+Alt+End in Chrome and Firefox,
and Ctrl+W, Alt+Tab and a held Esc in Chrome's full screen with the lock.
