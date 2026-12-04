# Brief 141: A touch tablet takes the touch sizes the phone has

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: the shell's 44 px rules keyed on the pointer as well as the width.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S6 (rank 10 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

The shell's 44 px targets come with the phone layout under 600 px (`phone:` in `apps/core/src/index.css`, kit menu
rows `max-[600px]:min-h-target`). A touch tablet at 768x1024 or 1024x768 keeps mouse sizes: taskbar buttons 32 px,
workspace pips 24, window title-band buttons 32x28, Start's search 40, Clear recent 32, Cover screen and Log off 34,
kit menu rows 27.

Shots: `shots/tablet-768-dark/start.png`, `shots/tablet-768-light/app-file-manager.png`.

## Decisions

None of them is open.

- **The floor follows the pointer too:** every 44 px rule that `phone:` or `max-[600px]:` gives the shell and the kit's
  menu rows also applies on a touch-only screen (`(hover: none) and (pointer: coarse)`), whatever the width. A `touch:`
  variant beside `phone:` in `index.css` carries it, raised the same way; kit code uses the media query itself.
- **What changes:** the taskbar's buttons and the four workspace pips (four 44 px pips; folding them into the phone's
  one button is the owner's call 3 and not this brief's), the window title-band buttons, Start's search and foot band
  buttons, and the kit's menu rows.
- **Nothing changes with a mouse** at any width.

## Files you OWN

- `apps/core/src/index.css`, `shared/components/taskbar/` (`Taskbar.tsx`, `WorkspacePips.tsx`, `Tray.tsx`,
  `StartMenu.tsx`), `shared/components/window/` (the title band), `packages/ui/src/components/ContextMenu.tsx`, their
  tests.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The phone layout under 600 px (approved 2026-11-13); the kit's buttons inside apps (brief 142).
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Tests: with the touch-only query on, the taskbar's buttons, a title-band button and a menu row carry the 44 px
   classes.
2. Build the variant and apply it.
3. Walk at 768x1024 and 1024x768 by touch, and 1280x800 with a mouse.

## Acceptance

- [ ] On both touch tablets every taskbar, title-band, Start and menu-row target is at least 44 px.
- [ ] At 1280x800 with a mouse nothing moved.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of Start, plus 768x1024 touch,
      read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
