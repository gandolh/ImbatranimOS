# Brief 151: A menu row that opens a dialog keeps focus

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: a focus race inside Base UI's menu, proven in a real browser.

Promoted 2026-12-05 from [the todo](../../todos/a-menu-row-that-opens-a-dialog-loses-focus.md) on the owner's ask to
take work from the backlog.

## Context

The kit's `ContextMenu` (`packages/ui/src/components/ContextMenu.tsx`) is a Base UI 1.9.0 `Menu` opened at a point.
When one of its rows opens a kit dialog in the same click, the dialog takes focus first and the closing menu then
hands focus back to what it opened from, so the dialog's field is left unfocused and the first key typed goes to the
desktop. Brief 127 met it in Rename and New, and each waits one task before it opens the prompt
(`untilMenuReturnsFocus` in `apps/core/src/shared/components/desktop/desktopActions.ts` and a copy in
`packages/ui/src/lib/newFileTypes.ts`). Every other row that opens a dialog straight from a menu has the same fault.

## Decisions

None of them is open.

- **Fixed once, in the kit, through `Menu.Popup`'s `finalFocus`.** The root popup takes a function that returns
  `false` (Base UI moves nothing) and, one task later, gives focus back to what had it when the menu opened, but only if
  nothing has taken it since: focus on the body, or still inside one of the menu's popups. A dialog that opened from a
  row keeps its field.
- **A submenu returns focus only while it is still inside the menu**, so closing a submenu by keyboard goes back to its
  parent row and a row in a submenu that opens a dialog keeps the dialog's field.
- **The two waits for a prompt go.** Move to's wait in `Desktop.tsx` stays: it opens no dialog, and it also runs for a
  drag onto a folder.
- **No kit version change.** `SHARED_KIT_VERSION` stays 1 (no prop or type changed) and `packages/ui` stays 1.8.0, as
  for brief 96's menu fixes. A kit app renders with the desktop's own `@imbatranim/ui`, so it gets the fix at once.

## Files you OWN

- `packages/ui/src/components/ContextMenu.tsx` and its test, `packages/ui/src/lib/newFileTypes.ts` (the wait only),
  `apps/core/src/shared/components/desktop/Desktop.tsx` (Rename's wait only).
- Corpus: [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), [status.md](../../wiki/status.md),
  [log.md](../../log.md), the todo.

## Files you must NOT touch

- `vendor/house-style/`, the dialogs, `SHARED_KIT_VERSION`.

## Steps

1. Two jsdom tests: a row that opens a `PromptDialog` leaves focus in its field; a row that opens nothing gives focus
   back to what the menu opened from. The first fails on the old menu.
2. The `finalFocus` change in `ContextMenu`, then the waits out.
3. A real browser: right-click → Rename by mouse and by keyboard, typing at once, and a plain row's close.

## Acceptance

- [ ] A row that opens a dialog leaves focus in the dialog's field, without a wait in the row.
- [ ] A row that opens nothing, and Escape, give focus back to what the menu opened from.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.
- On the desktop and in Files, right-click an item → Rename and type straight away: the letters go into the field.

## Owner decisions

- Asked 2026-12-05 (owner): "Can you promote some of the work from backlog and start working on it". The pick and the
  fix are the controller's call.

## Outcome (2026-12-05)

Built as briefed. The root `Menu.Popup` takes `finalFocus={giveFocusBack}`: it records the element that had focus when
the menu mounted, returns `false`, and a task later focuses that element again if it is still in the page and focus is
on the body or inside one of the menu's popups. A submenu's popup takes `submenuFocus`, which lets Base UI restore focus
only while focus is still in the menu. A first try that returned `true` when focus was on the body failed: it ran
before the dialog took focus, and Base UI's own delayed restore then took it back. Rename's wait in `Desktop.tsx` and
New's wait in `newFileTypes.ts` are gone; Move to keeps its wait (no dialog, and a drag onto a folder runs it too).
`SHARED_KIT_VERSION` stays 1 and `packages/ui` stays 1.8.0.

Three new tests in `ContextMenu.test.tsx`: a Rename row that opens a `PromptDialog` leaves focus on the dialog's input,
and a Refresh row's close and an Escape each give focus back to the desktop button. On the old menu the first fails
(focus on the button). In headless Chromium, on a throwaway Vite page with the kit's `ContextMenu` and `PromptDialog`: the old code
left Rename by mouse with focus on the desktop button and the typed letter outside the field; the new code puts focus
in the input by mouse and by keyboard (the field reads `notes.txtX` after typing X), and a Refresh by mouse returns
focus to the desktop button. The page was deleted afterwards.

**Ticket:** none moved; the board was not reachable from this session.
**Commits:** this commit.
**Checks run:** `ContextMenu.test.tsx` 20 of 20; the kit's tests 141 of 141; the desktop's 84 of 84. `npm run check`:
typecheck, lint, format and conventions pass; every workspace's tests pass but the backend's, where the same 3 archive
and backup tar-symlink tests fail as for brief 150 (this container's `tar` wrapper); the backend's e2e suite, run on
its own, 226 of 226. `bash corpus/lint.sh` OK.
**Checks skipped:** a walk in the dev container's desktop and Files (its Docker is not in this session); the browser
check used the kit's own components on a bare page instead.
**Owner steps:** `node cli.ts imbatranim-os server` from vps-deploy; then right-click → Rename on the desktop and in
Files and type at once.
