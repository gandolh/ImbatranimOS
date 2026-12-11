# Brief 166: The touch shell: one toast at a time on a phone, one workspace button on a touch tablet, windows maximised on a touch-only screen

**Depends on:** brief 162 (`TOUCH_ONLY` and `useTouchOnly()` in the kit), brief 141 (touch tablets take the touch sizes),
brief 134 (toasts and notifications on touch).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: three small shell changes, each with a unit test and a check in an e2e spec.

Filed 2026-12-11 from the owner's answers to calls 2, 3 and 4 of
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), and the toast item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md).

## Context

1. **Toasts.** `notificationStore.ts:98-99` records every notification and, unless Do Not Disturb is on, puts its id at
   the front of `toasts`; `ToastHost.tsx:127-131` draws up to five. Since brief 134 a phone toast with two actions is 158 px
   tall, so four reach high up a 390 screen.
2. **Workspace pips.** `WorkspacePips.tsx:39` shows the four pips group with `phone:hidden`, and the one button
   (`:78`, the number over four dots, a menu) with `phone:flex hidden`, so only widths under 600 px get the button.
   On a touch tablet the four pips are 44 px each (brief 141) and take 176 px of a 768 taskbar.
3. **Windows on a touch tablet.** `openingPlace` (`windowStore.ts:515-540`) maximises a new window only when
   `isPhoneWidth(viewport.width)`; from 600 px up a window opens at its default size (or, for `fill` apps under 1280 px,
   the desktop less 8 px). A 768 tablet shows Calendar as a 720x560 box over the icons. `taskbarHeight` already treats a
   touch-only screen like a phone (`windowStore.ts:98-102`), and `isTouchOnly()` is core's non-hook reader of the kit's
   `TOUCH_ONLY` (`shared/lib/touchOnly.ts`).

## Decisions

All settled, none open.

- **One toast at a time on a phone.** The owner, 2026-12-11, call 2 (b): "toasts on a phone show one at a time, the
  rest go straight to the notification panel", as Android's heads-up notifications do. A phone is a width under 600 px
  (`isPhoneWidth`, `lib/phone.ts`, read when the notification is raised). While a toast is live, a notification raised
  on a phone is recorded in the history, unread, exactly as with Do Not Disturb, and gets no toast. Once the live toast
  is dismissed or times out, the next notification raised gets one. No level is exempt (an error toast stays until it
  is dismissed, as today, and meanwhile the others go to the panel). At 600 px and over the stack is unchanged.
- **One workspace button on a touch tablet.** The owner, 2026-12-11, call 3 (b): touch tablets use the phone's one
  workspace button instead of four pips. On any touch-only screen (`(hover: none) and (pointer: coarse)`, the
  `touch:` variant, whatever the width) the button shows and the pips group is hidden; on a mouse screen the pips stay
  at every width, and a phone-width mouse window keeps the button as today. The button, its menu and the long press are
  unchanged. This widens the 2026-11-13 approval of the phone taskbar, which gave the button to widths under 600 px only.
- **Windows open maximised on a touch-only screen.** The owner, 2026-12-11, call 4 (b): "windows open maximised on a
  touch-only screen at any width, the restore button kept", as iPadOS and ChromeOS's tablet mode do. `openingPlace`
  returns the phone's maximised place (position 0,0, the desktop's width, the height above the taskbar) when
  `isPhoneWidth(width) || isTouchOnly()`, and this wins over a `fill` window's margin. The restore button stays where
  it is today: the title band's Maximise/Restore button is `phone:hidden` (`Window.tsx:405`), so a phone keeps no
  button, and a touch tablet from 600 px has it and can restore a window to its floating size. Windows already open are
  not re-placed when the screen turns or resizes.

## Steps

1. Tests first, see them fail:
   - `notificationStore.test.ts`: at a phone width a second notification raised while a toast is live is in
     `notifications`, unread, and not in `toasts`; after `dismissToast` the next one is toasted; at 1280 two toasts stack.
   - `windowStore.test.ts` (it already stubs `matchMedia` for a touch-only screen): `openingPlace` at 768x1024 touch-only
     is maximised above the 56 px taskbar, also for a `fill` app; at 768 with a mouse it is today's null; at 1280 touch-only
     it is maximised.
   - A `WorkspacePips` test: touch-only shows the button and not the pips group; a mouse at 1280 the reverse.
2. The store gate in `notificationStore.ts`; `openingPlace`; `WorkspacePips.tsx` (`touch:` variants beside the `phone:` ones).
3. E2E in `apps/core/e2e/notifications.spec.ts` and `taskbarWidth.spec.ts` (or a new spec): at phone-390 touch two
   notifications raised together show one toast and both in the panel; at a 768x1024 touch context the taskbar has the
   one workspace button, no pips, and a newly opened Calendar fills the desktop above the taskbar.
4. Walk at 390x844 (toasts), 768x1024 (the taskbar, a Calendar and a Files window) in Apricot light and Classic dark,
   and 1280x800 with a mouse (unchanged), before and after; read the shots.

## Files you OWN

- `apps/core/src/shared/store/notificationStore.ts` and its test, `shared/store/windowStore.ts` and its test,
  `shared/components/taskbar/WorkspacePips.tsx` (and its test), the e2e specs named above.
- Corpus: [small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md),
  [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The task strip and `Taskbar.tsx`'s layout, the Start sheet, `ToastHost.tsx`'s mouse-screen stack, `packages/ui`.

## Acceptance

- [ ] At phone width two notifications raised together give one toast and two unread items in the panel; at 1280 they
      stack as today.
- [ ] At 768x1024 touch the taskbar shows the one workspace button and no pips; at 768 with a mouse and at 1280 the
      four pips show; the phone is unchanged.
- [ ] At 768x1024 touch a new window opens maximised above the taskbar and the Maximise/Restore button restores it; at
      1024x768 touch likewise; at 1280x800 with a mouse windows open as today.
- [ ] The new tests fail on today's code and pass after.
- [ ] Shots read. `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- 2026-12-11 (owner): call 2 (b) one toast at a time on a phone; call 3 (b) one workspace button on a touch tablet;
  call 4 (b) windows open maximised on a touch-only screen, the restore button kept.

## Outcome (2026-12-11)

Built in f148281a (1.609.0), Ready for deploy, as decided. Walked before and after in the dev container with real taps.

| | Before | After |
|---|---|---|
| Three notifications raised together at 390x844 | 3 toasts | 1 toast, 3 unread in the panel |
| The same at 768 touch and at 1280 | 3 toasts | 3 toasts |
| Calendar opened at 768x1024 touch | 720x560, floating | 768x968, maximised above the taskbar |
| Calendar opened at 1024x768 touch | 720x560, floating | 1024x712, maximised |
| Calendar opened at 1280x800 with a mouse | 720x560, floating | the same |

- **The taskbar on a touch tablet.** The four pips were 176 px wide and cut the one open window's task to "Calenc" at
  768; with the one button the task shows whole, and two fit beside it.
- **Restore** puts a maximised window back at its own size, 720x560 for Calendar, on both touch tablet orientations.
- **The pips' 44 px touch sizes are gone** from `WorkspacePips.tsx`: no touch-only screen draws them any more.
- **E2E.** The taskbar and window checks are in a new `touchTablet.spec.ts` (two touch screens, two mouse ones), because
  `taskbarWidth.spec.ts` runs only on phones; the toast check is in `notifications.spec.ts`.
