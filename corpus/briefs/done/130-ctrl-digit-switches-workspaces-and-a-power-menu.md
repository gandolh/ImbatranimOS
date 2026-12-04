# Brief 130: Ctrl+1 to 4 switch workspaces, full screen holds the keyboard, and a power menu opens from the keyboard

**Depends on:** brief 125 (the web app manifest this brief's notes rely on).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: global shortcuts that Linux windows must give up, full screen with keyboard lock, and a small dialog.

Filed 2026-12-02 from two of the owner's questions. Both are about what a browser lets a page capture, so the brief
builds what is possible and records what isn't, with the reason.

## Context

The owner, 2026-12-02: "Can we capture the power keys to open the power menu? Can we capture ctrl + key to switch
desktops?"

What the code does today:

- **Some workspace shortcuts exist already.** [useWindowHotkeys.ts](../../../apps/core/src/shared/hooks/useWindowHotkeys.ts):
  - Ctrl+Alt+1…4 jump to a workspace;
  - Ctrl+Alt+Shift+1…4 carry the focused window there;
  - Ctrl+Alt+←/→ go to the previous or next one;
  - Mod+W closes the focused window, with the note "The browser may intercept this before the desktop does".

  The workspace buttons' tooltips say "Workspace N (Ctrl+Alt+N)"
  ([WorkspacePips.tsx](../../../apps/core/src/shared/components/taskbar/WorkspacePips.tsx)). The Ctrl+key half of the
  ask is therefore half built, with Alt added.
- **Linux windows give up only the desktop's shortcuts.** A Linux window passes every key to its app except the
  registered global and window-management shortcuts
  ([desktopKeys.ts](../../../apps/core/src/modules/linux-windows/desktopKeys.ts), `isDesktopShortcut`).
- **Nothing in core uses full screen or the Keyboard Lock API.**
- **There is no power menu.** Start's foot band holds "Cover screen" and "Log off"
  ([StartMenu.tsx](../../../apps/core/src/shared/components/taskbar/StartMenu.tsx), `handleLock` and `handleLogout`).
  The old strip under Start had a power glyph that did nothing, and the redesign of 2026-11-13 removed it.

What the browsers allow, checked on 2026-12-02 against their sources:

- **Chromium keeps only a short list from pages.** That list, `kReservedCommandIds` in
  `chrome/browser/ui/accelerator_table.cc`:
  - close tab (Ctrl+W, Ctrl+F4) and close window (Ctrl+Shift+W);
  - new tab (Ctrl+T), new window (Ctrl+N), and the new incognito and isolated windows;
  - restore tab (Ctrl+Shift+T);
  - next and previous tab (Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+PgDn, Ctrl+PgUp);
  - exit.

  Choosing a tab is not on the list: Ctrl+1…8 map to `IDC_SELECT_TAB_0`…`7` and Ctrl+9 to `IDC_SELECT_LAST_TAB` in
  the same file, so a page that cancels the keydown keeps the key.
  `IsReservedCommandOrKey` in `browser_command_controller.cc` adds two cases: in browser full screen only full screen
  and exit stay reserved, and in an installed app window nothing is.
- **Firefox is the same for tab keys.** It marks close, new window, new tab, restore, quit and its full-screen keys
  `reserved="true"`. Its tab keys, `key_selectTab1` to `key_selectLastTab`, are not reserved (`browser-sets.inc`).
- **Keys the operating system takes never reach the browser at all.** Examples: Alt+Tab, the Windows or Super key, and
  Ctrl+Alt+Delete on Windows.
- **The Keyboard Lock API passes some of those on.** `navigator.keyboard.lock()` lets the page have whichever of them
  the system allows, such as Alt+Tab and Esc; Chrome leaves when Esc is held for 2 s. It is Chromium only, works only in
  full screen the page itself started, and since Chrome 130 asks the user's permission. Firefox and Safari don't have
  it.
- **The power button never reaches a page.** `KeyboardEvent` has the codes "Power", "Sleep" and "WakeUp", and Chromium
  maps them from Linux's `KEY_POWER` and Windows' scan code E05E, with none on macOS (`dom_code_data.inc`). Every system
  acts on the button before a page could see it:
  - Android's window manager keeps `KEYCODE_POWER` from all apps;
  - iOS, iPadOS, ChromeOS and macOS handle it themselves;
  - Windows runs its power action;
  - on a Linux desktop, systemd-logind and the desktop take it unless set to ignore it.

  None of the owner's devices will deliver it.

## Decisions

All settled. None of them is open.

- **Ctrl+1…4 jump to workspace 1 to 4 in a normal browser tab,** like macOS's Control-1…4 for Spaces. The key is
  literally Ctrl on every system, never Cmd: Cmd+1…9 is the Mac browsers' tab key, and Control-N on macOS reaches the
  page only if the owner hasn't given it to Mission Control. Ctrl+Alt+1…4 stays as a second binding. Ctrl+Shift+digit
  stays free, since Notepad uses it for headings. The pips' tooltips say "Workspace N (Ctrl+N)".
- **The desktop keeps Ctrl+1…4 inside a Linux window too,** as GNOME keeps Super+1…9. Because the shortcut registry
  holds it, `isDesktopShortcut` keeps it with no new code. The cost: a Linux app's own Ctrl+1…4, such as LibreOffice
  Writer's heading styles, no longer reach it. Firefox's tab keys on Linux are Alt+1…9 and keep working. The
  shortcut's note says so.
- **Full screen, with the keyboard held where the browser allows:**
  - The desktop's background menu gets "Full screen" (or "Leave full screen" while in it), as its last row, after a
    separator below "Change wallpaper" (the order brief 127 sets).
  - It calls `document.documentElement.requestFullscreen()`, then `navigator.keyboard.lock()` where that exists.
  - While the lock holds, Mod+W closes the focused window instead of the tab, and Alt+Tab opens the desktop's own
    switcher. Without the lock (Firefox, or Chromium refused), browser full screen still lets Ctrl+W, Ctrl+T and
    Ctrl+Tab through to the page.
  - The row is hidden where `document.fullscreenEnabled` is false, as on an iPhone.
  - Controller's call (owner may overrule): the desktop menu is the place. Alternatives: a tray button, or a row in
    Start's foot band.
- **The installed app window (brief 125) needs nothing built.** Chromium reserves no key there, so Mod+W and Ctrl+T
  reach the desktop. The shortcuts' notes and the wiki page say so.
- **The power menu is a small dialog,** like GNOME's Ctrl+Alt+Delete dialog and Android's power menu:
  - It holds "Cover screen" and "Log off" (the foot band's own actions, words and icons, moved into one shared
    function), and "Cancel".
  - Controller's call (owner may overrule): it is titled "Power", the owner's word.
  - Ctrl+Alt+End opens it, the key remote desktops use in place of Ctrl+Alt+Delete because Windows keeps
    Ctrl+Alt+Delete and no system takes Ctrl+Alt+End.
  - Ctrl+Alt+Delete opens it too, where the system lets that through.
  - So does a key event with `code` "Power" or `key` "Power" or "PowerOff", for a system that ever passes one.
  - It is registered in the shortcut list with a note that the power button itself can't reach a page.
- **The shortcut descriptions follow the unslop rows:** "Jump to workspace 1 to 4" and "Carry the focused window to
  workspace 1 to 4 and follow it". This brief takes those two rows of the todo.
- **What can and can't be captured gets its own page,** `wiki/browser-key-limits.md` (ui-conventions.md is at the size
  limit). It lists, per browser and per situation (tab, full screen with or without the lock, installed window), which
  keys reach the desktop, with the sources above. The power button gets a paragraph of its own.

## Files you OWN

- [useWindowHotkeys.ts](../../../apps/core/src/shared/hooks/useWindowHotkeys.ts), [useGlobalHotkeys.ts](../../../apps/core/src/shared/hooks/useGlobalHotkeys.ts)
  (only if the power key needs `code` matching), [WorkspacePips.tsx](../../../apps/core/src/shared/components/taskbar/WorkspacePips.tsx) (tooltips)
- [DesktopContextMenu.tsx](../../../apps/core/src/shared/components/desktop/DesktopContextMenu.tsx) (the full-screen row)
- `apps/core/src/shared/components/power/PowerDialog.tsx` (new) and a shared session-actions function used by it and by
  [StartMenu.tsx](../../../apps/core/src/shared/components/taskbar/StartMenu.tsx)
- Tests for all of the above, and [desktopKeys.test.ts](../../../apps/core/src/modules/linux-windows/desktopKeys.test.ts)
- Corpus: `wiki/browser-key-limits.md` (new), [todos/unslop-the-ui.md](../../todos/unslop-the-ui.md) (mark the two rows
  as taken), [status.md](../../wiki/status.md), [log.md](../../log.md)

## Files you must NOT touch

- `apps/backend/`, the Wayland host, other repos.

## Steps

1. Ctrl+1…4 with tests:
   - `ctrl+2` matches, while `ctrl+shift+2` and `meta+2` don't;
   - `isDesktopShortcut` keeps `ctrl+3` from a Linux window.
2. The power dialog and the shared session actions, with tests: Ctrl+Alt+End opens it, and so does a synthetic event
   with `code: "Power"`; Cover screen and Log off do what the foot band does.
3. Full screen and the keyboard lock, with tests that stub `requestFullscreen`, `fullscreenEnabled` and
   `navigator.keyboard`.
4. Walk in the dev container: the shortcuts overlay (`?`) lists the new rows; the desktop menu shows "Full screen".
   Playwright's key presses skip the browser's own shortcuts, so they can't show whether a browser would steal a key.
   That check is the owner's, below.
5. Write the wiki page.

## Acceptance

- [ ] Ctrl+1…4 and Ctrl+Alt+1…4 both jump; a Linux window gives up Ctrl+1…4; the tests pass.
- [ ] Ctrl+Alt+End opens the power dialog; its two actions match the foot band's.
- [ ] "Full screen" enters full screen and takes the keyboard lock where it exists, and is hidden where full screen
      isn't offered.
- [ ] `wiki/browser-key-limits.md` records what reaches the desktop and what can't, the power button included.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.
- [ ] End move `ready_for_deploy`, its deploy steps followed by the owner's checks below.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.
- On the laptop, in Chrome and in Firefox:
  - press Ctrl+2 and check that the desktop shows workspace 2 while the browser stays on its tab;
  - press Ctrl+Alt+End and check that the power dialog opens.
- In Chrome, choose "Full screen" from the desktop menu and allow the keyboard prompt, then check that:
  - Ctrl+W closes the focused window and not the tab;
  - Alt+Tab opens the desktop's switcher;
  - holding Esc leaves full screen.
- Safari stays unchecked, since there is no Mac.

## Owner decisions

- Asked 2026-12-02 (owner): "Can we capture the power keys to open the power menu? Can we capture ctrl + key to switch
  desktops?" Answer: the power button, no, on any of the owner's devices, so a keyboard shortcut opens the menu; Ctrl+1
  to 4, yes, in Chrome and Firefox. The controller's calls listed for the owner: the full-screen row in the desktop
  menu, and the dialog's title.

## Outcome (2026-12-04)

Built as decided; ready for deploy, with the owner's browser checks below still open.

- **Ctrl+1…4** jump to workspace 1 to 4 beside Ctrl+Alt+1…4 (`useWindowHotkeys.ts`); the pips say "Workspace N
  (Ctrl+N)". A shortcut row can now carry a second binding, `alsoKeys` (`shortcutRegistry.ts`): the list shows "Ctrl +
  1…4 or Ctrl + Alt + 1…4", `useRegisteredHotkeys` binds both, and `isDesktopShortcut` reads both, so a Linux window
  gives up Ctrl+1…4 as the brief wanted. The row's note says an app's own Ctrl+1…4 no longer reach it.
- **The power dialog** (`shared/components/power/PowerDialog.tsx`), titled "Power": Cover screen, Log off and Cancel,
  focus on Cover screen. The two actions, words and icons are `sessionActions.ts`, which Start's foot band now uses
  too. Ctrl+Alt+End opens it, and Ctrl+Alt+Delete and a power key (`key` "Power" or "PowerOff", or `code` "Power"
  alone, a match added to `eventMatchesBinding`) where a system passes them on. One row in the list with all three
  keys and the note that the power button itself never reaches a page.
- **Full screen** is the desktop menu's last row after a separator, "Leave full screen" while in it, hidden where
  `document.fullscreenEnabled` is false (`desktop/fullScreen.ts`). It asks for `requestFullscreen()` then
  `navigator.keyboard.lock()` where that exists; a refused lock still leaves full screen, and the lock is given back
  when full screen ends by the row or by the browser. Mod+W's note now says where it reaches the desktop.
- **The installed app's window** needed nothing; the page and Mod+W's note say so.
- The page is [browser-key-limits.md](../../wiki/browser-key-limits.md). The unslop todo's two workspace rows are
  marked taken.

Walked in the dev container (Vite and the backend on the host) at 1280x800 Apricot light and 390x844 Apricot dark:
the list shows both rows; the desktop menu reads New, Open in Files, Change wallpaper, Full screen; Ctrl+2 pressed pip
2; Ctrl+Alt+End opened Power with focus on Cover screen, and Cancel closed it. Shots (outside the repo):
`/tmp/claude-0/s/579182637829/scratchpad/os130/`. On a phone the dialog's Cancel is the kit's 28 px button; brief 142
gives kit buttons their touch size.

**Ticket:** none moved; the board was not reachable from this session (no address or token).
**Commits:** this commit (1.521.0).
**Checks run:** `npm run check`: typecheck, lint, conventions and format pass (format after Prettier rewrapped two new
tests); every workspace's tests pass but the backend's, where 3 of 1,171 fail: the archive and backup tests that build a
tar with a symlink escaping its folder. This container's `tar` is a wrapper that keeps an archive's links inside its
folder, so the hostile fixture can't be made here; the backend is untouched by this brief. `bash corpus/lint.sh` OK.
**Checks skipped:** the three backend tests above, which need a stock `tar` (the dev image has one).
**Owner steps:** `node cli.ts imbatranim-os server` from vps-deploy; then the checks in Owner steps above, in Chrome and
Firefox on the laptop.
