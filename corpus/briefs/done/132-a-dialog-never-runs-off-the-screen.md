# Brief 132: A dialog never runs off the screen

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one kit component, its test and a walk.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S1 (rank 1 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

The kit's `Dialog` (`packages/ui/src/components/Dialog.tsx`) centres its popup with `top-1/2 left-1/2`
and a translate, and nothing caps its height: the body (`p-3`) never scrolls. The shortcuts overlay
(`apps/core/src/shared/components/shortcuts/ShortcutsOverlay.tsx`, F1 or `?`) is the case. It is 1883 px tall at
390x844, 1059 px at 1024x600 and 1016 px at 1280x720, so at every size the walk tried, a laptop's included, its title
band and Close sit above the screen and the list cannot be scrolled. Close is 24 px, small for a finger. Any long
dialog in imbatranim-apps' kit apps has the same gap.

Shots from the walk: `shots/laptop-1280x720-dark/shortcuts.png`, `shots/phone-390-dark/shortcuts.png`.

## Decisions

None of them is open.

- **Height:** the popup is at most the visible height less 16 px above and below (`100dvh`, so a phone's browser
  bars and, later, its keyboard count). The title band stays put and the body scrolls inside, with the kit's
  `ScrollArea`.
- **Width:** at most the screen's width less 16 px a side. The 320 px minimum stays, so the narrowest phone (360) still
  has 20 px each side.
- **Close:** 44 px on a touch-only screen (`(hover: none) and (pointer: coarse)`, the same test as core's
  `isTouchOnly()`), 24 px elsewhere as today.
- **The kit's version:** the change adds no prop, so `SHARED_KIT_VERSION` stays 1; the outcome note names the commit
  imbatranim-apps syncs the kit to.

## Files you OWN

- `packages/ui/src/components/Dialog.tsx` and `Dialog.test.tsx`.
- `ShortcutsOverlay.tsx`, only if its own markup fights the cap.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- `FilePicker.tsx` (brief 133 sizes it), the other dialogs' own sizes.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test that fails today: the popup carries the height and width caps, and the body is the scrolling element.
2. Build the caps and the touch Close.
3. Walk the shortcuts overlay at 390x844, 360x640, 768x1024, 1024x600 and 1280x720: title and Close on screen, the
   list scrolls to its last row. Walk Calendar's New event and File Manager's New folder at 1280x800 and 390x844: they
   look as they did.

## Acceptance

- [ ] At every viewport above, the shortcuts overlay's title band and Close are on screen and its last row can be
      scrolled to.
- [ ] Close measures 44 px on a touch-only screen and 24 px with a mouse.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of the shortcuts overlay, read, in
      a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-08, 1.527.0, commit `2852eaf4`)

The kit's `Dialog` popup is now a flex column capped at `100dvh - 16px` high and `100vw - 16px` wide; the title band
stays (`shrink-0`) and the body sits in the kit's `ScrollArea`. Close is 44 px under `(hover: none) and (pointer:
coarse)` and 24 px elsewhere. `SHARED_KIT_VERSION` stays 1: imbatranim-apps syncs the kit to `2852eaf4`.

One call the brief did not make: the taskbar (z 9000) sits above a dialog (z 1001), so a popup capped only by the
screen still ran 36 to 48 px under it and hid the last row's lower part. The cap also subtracts twice a CSS variable,
`--k-dialog-inset` (default 0, so a kit app without a taskbar is unchanged); core's `index.css` sets it to the
taskbar's 44 px, 56 px under 600 px. A dialog that already fits is not moved. No prop was added.

Walked in the dev container with the shortcuts overlay (Apricot dark): at 390x844, 360x640, 768x1024, 1024x600 and
1280x720 the title band and Close are on screen, the list scrolls to its last row, which ends above the taskbar. Close
measured 44 px on the phone and tablet contexts and 24 px on the laptops. Calendar's New event and File Manager's New
folder look as before at 1280x800 and 390x844. Shots: `os-briefs-2026-12-08/132/before/` and `.../132/after/`
(`shortcuts__1280x800__apricot-light.png`, `shortcuts__390x844__apricot-dark.png`, and the two dialogs); the
scrolled-to-the-end ones are in `.../132/end/`.

Core's `Desktop.test.tsx` gained the `getAnimations` stub the other jsdom tests use: the dialog's scroll area calls it.
Not fixed: at 320 px the shortcuts overlay's first row still squeezes its text beside two long key badges.
