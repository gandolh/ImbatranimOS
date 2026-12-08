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

## Outcome (2026-12-08, 1.532.0, commits `f73da7e4` and `bf208777`)

**Why the first open missed** (step 1, on Vite and on a `vite build` of the desktop): the panel was a lazy part inside
the kit `Popover`. On the first open React suspended it and showed its content at least 300 ms later (its Suspense
reveal throttle), after Base UI had placed the empty 2x2 popup at the bell's corner. The 322x347 panel then opened from
that corner past the screen's edge; on a touch screen Chrome widened its layout viewport to take it in (390x844 read
502x1087, 768x1024 read 862x1150), and the fixed taskbar stretched with it. Preloading the chunk did not help: the
first render still suspends. So the panel's part loads with the Tray: `Tray.tsx` imports `NotificationPanel`, and
the popover places the whole panel from its first frame.

**What shipped:**
- Under 600 px the panel is the kit `BottomSheet` (`NotificationSheet.tsx`) in a layer portalled to body that ends at
  the taskbar's top (`bottom: var(--k-dialog-inset)`), as Start's phone sheet sits; the taskbar is not dimmed. The
  sheet is a lazy part mounted closed on a phone, so its drawer code loads with the Tray there and nowhere else.
  The sheet's modal backdrop takes every tap while it is open, so a second tap on the bell closes it.
- `html` and `body` clip overflow (`overflow: clip`, with `hidden` before it for Safari before 16) and `body` is
  `position: relative`. The brief named the clip alone; measured, it does not stop the widening, because Base UI
  places popups absolutely in body and html's clip does not catch them (a box past the edge still read 632 at 390).
  With body positioned it reads 390. The clock and volume popovers measured the same boxes before and after.
- On a touch-only screen an item's Remove shows at rest; Remove, DND, Mark all read, Clear all, a toast's dismiss,
  its actions and its clickable text are 44 px (`[@media(hover:none)_and_(pointer:coarse)]:`, as the kit Dialog's
  Close). The popover panel is at most `100vw - 16px` wide with its border. The toasts keep their stack.
- `useMedia` moved from `FilePicker.tsx` to `shared/lib/useMedia.ts`; `PHONE` (`lib/phone.ts`) and `TOUCH_ONLY`
  (`shared/lib/touchOnly.ts`) are exported and shared.
- First load (the files `index.html` loads): 292.2 to 296.9 kB gzip, the panel and the kit `ScrollArea` now in it.
  Putting the sheet in the Tray's code too would have added 11 kB gzip, the drawer, to every screen.

**Tests:** `apps/core/e2e/notifications.spec.ts` (run by hand against the dev container, project `phone-390`; each
test sets its own screen): the first and second opens at 390x844, 360x640, 768x1024, 1024x768 (touch) and 1280x800
(mouse) keep `innerWidth` and show the whole panel; a box placed past a phone's edge leaves `innerWidth` alone; a
finger removes an item and the panel's controls are 44 px at 390 and 768; a toast's dismiss and actions are 44 px.
On the old code 8 of 9 failed for those reasons (innerWidth 630, 600, 993, 1248; Remove at opacity 0; a 20 px
dismiss); all 9 pass. `Tray.test.tsx` gained the phone sheet and the popover from 600 px up (the sheet test fails with
the phone branch switched off). `npm run check` exits 0.

**Walk** (run folder `os-briefs-2026-12-08/134/`): `repro.mjs` measured both opens on Vite and on the built desktop,
before (`before/`) and after (`after2/`, final; `after/` is superseded). The walk's probe (`walk/out/134-after2.json`)
finds no small target, no control out of reach and no sideways page on the notifications and toasts surfaces at
390x844, 360x640, 768x1024, 1024x768 and 1280x800. Shots read: `before/` and `after2/` hold
`notifications-first`, `notifications-second` and `toasts` at 1280x800 in Apricot light and at 390x844 in Apricot
dark (plus 360x640, 768x1024 and 1024x768, and Classic dark at 390x844 and 768x1024 in `after2/`).

**Left for later:** a phone toast with two actions is 158 px tall now (two 44 px rows), so four toasts reach higher on
a 390 screen; whether a phone shows one at a time stays the owner's call 2 on
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md).
