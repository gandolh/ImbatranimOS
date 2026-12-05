# Brief 137: The phone's keyboard resizes the desktop, and the taskbar steps aside while typing

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: a viewport key, a keyboard test and the taskbar's height; the owner checks it on the phone.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S5 (rank 6 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

The rule is [research-phone-keyboard.md](../../wiki/research-phone-keyboard.md). In short: Chrome on Android
resizes only the visual viewport by default, so a maximised window keeps its height and its lower half sits under the
keyboard. `interactive-widget=resizes-content` makes the layout viewport shrink with it. The desktop already listens:
`App.tsx` calls `reflowToViewport()` on `resize`, which fits maximised windows to `innerHeight - taskbarHeight()`
(`apps/core/src/shared/store/windowStore.ts`). The Linux connection sends a `viewport` message on the same event.

## Decisions

None of them is open.

- **The viewport tag** in `apps/core/index.html` takes `interactive-widget=resizes-content`.
- **Keyboard up** means a touch-only screen, an editable element focused, and `innerHeight` more than 150 px under the
  tallest seen at this width. While it holds, `taskbarHeight()` answers 0 and the taskbar is hidden; it comes back
  when the field loses focus or the height returns.
- **The VirtualKeyboard API is not used** (Chromium-only, and it makes the page lay itself out).

## Files you OWN

- `apps/core/index.html`, `apps/core/src/App.tsx`, `windowStore.ts`'s `taskbarHeight`, the taskbar's visibility, a
  small keyboard-state module beside `shared/lib/touchOnly.ts`, their tests.
- Corpus: [research-phone-keyboard.md](../../wiki/research-phone-keyboard.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The Linux connection's `viewport` message (it already follows `resize`).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Tests: the keyboard state turns on and off from focus and height; `taskbarHeight()` answers 0 while it is on.
2. Build it. In emulation, shrink the viewport by 300 px with a field focused and check the maximised window fits and
   the taskbar is gone.
3. Hand the phone check to the owner.

## Acceptance

- [ ] The tests pass and the emulated shrink behaves as above.
- [ ] **The owner's check on the Android phone:** Notepad maximised, tap low in the text: the window ends above the
      keyboard with the caret in view and no taskbar; hide the keyboard: the taskbar is back. The same in Terminal and
      in the palette's field, and XTerm redraws once per open. End move `ready_for_test` with these notes.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of Notepad with the emulated
      keyboard, read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.
- The Android check in Acceptance, after the deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
