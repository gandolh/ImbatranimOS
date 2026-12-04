# Brief 134: Notifications open on the screen, and the panel and toasts take a finger

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: a placement bug on touch viewports, with a lazy part and a page that must not widen.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S4 (rank 3 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

On a touch screen the notification panel's first open in a page lands off the screen. Part 1 of the walk saw its top
at y 973 on an 844 screen and the page widened to 514 px at 390 and 874 at 768; the second open was placed right.
Part 2 measured the mechanism. On a touch viewport the misplaced panel overflows the screen, so Chrome widens the
layout viewport to fit it: 390x844 read 636x1377, and the panel was placed at (192, 1213) in the wider box. A mouse at
390 placed the same panel at (5, 683). Part 1's likely cause is the lazy panel (`NotificationPanel` through
`lazyPart` in `taskbar/Tray.tsx`, preloaded only on hover or focus) arriving after the kit `Popover` placed it.

On touch, an item's Remove shows only on hover (`NotificationPanel.tsx`, `opacity-0 group-hover:opacity-100`), so a
finger can only Clear all. Do Not Disturb, Mark all read and Clear all are 21 to 23 px, a toast's dismiss is 20 px
and its actions 21 px (`ToastHost.tsx`).

Shots: `shots/phone-390-dark/notifications.png`, `shots/phone-390-dark/toast.png`.

## Decisions

None of them is open.

- **On the screen the first time:** the panel is placed once its content has mounted, or its part loads with the Tray;
  the build finds which and says so. It is never wider than the screen less 16 px.
- **Under 600 px** it opens as the kit's `BottomSheet` above the taskbar, the way Start's phone sheet sits.
- **No popup widens the page:** the desktop's root clips overflow on both axes (`overflow: clip` on `html` and
  `body`), so Chrome's layout viewport cannot grow to fit something misplaced. A test reads `innerWidth` after
  opening the panel on a touch viewport.
- **Touch sizes:** an item's Remove shows at rest on a touch-only screen; Do Not Disturb, Mark all read, Clear all and
  a toast's dismiss and actions are 44 px there.
- **Toasts keep their stack.** Whether a phone shows one at a time is the owner's call 2 on the page.

## Files you OWN

- `apps/core/src/shared/components/notifications/` (`NotificationPanel.tsx`, `ToastHost.tsx`), `taskbar/Tray.tsx`,
  `apps/core/src/index.css` (the root clip), their tests.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The kit `Popover`'s placement for every other popup, unless the build shows the fault is there; then the fix
  stays additive.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Reproduce on the built desktop (`npm run build`, then the backend serving it) as well as on Vite: the first open on
   a touch viewport at 390x844 and 768x1024, with `innerWidth` read after it.
2. A test that fails today, then the fix, the phone sheet and the touch sizes.
3. Walk at 390x844, 360x640, 768x1024 and 1024x768 with four notifications, first and second open each, and at
   1280x800 with a mouse.

## Acceptance

- [ ] On every touch viewport above, the first and second opens show the whole panel on the screen and
      `innerWidth` stays the screen's width.
- [ ] An item can be removed by touch, and every control in the panel and on a toast is 44 px on a touch-only
      screen.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of the panel (first open) and a
      toast, read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
