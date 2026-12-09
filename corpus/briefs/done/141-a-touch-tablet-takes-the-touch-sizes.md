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

## Outcome (2026-12-09, 1.551.0, ready for deploy)

A `touch:` variant in core's `index.css` (`@media (hover: none) and (pointer: coarse)`), declared before `phone:` so the
phone's own sizes still win under 600 px. On a touch-only screen of any width: the taskbar is 56 px (`taskbarHeight()`
and `--k-dialog-inset` follow, and Start rises above it), Start, Search and the task buttons are 48 px high, Search and
the tray's volume and bell 44 px wide, the four workspace pips 44 px, the title band 48 px with 44 px buttons, Start's
search and its Cover screen and Log off buttons 48 px, Clear recent 44 px, and the kit's menu rows have a 44 px floor
(`[@media(hover:none)_and_(pointer:coarse)]:min-h-target`). The new tests (taskbar, title band, menu row classes and
`taskbarHeight()` on a touch-only screen) failed on the old code, then passed. Walked in the dev container: at 768x1024
and 1024x768 every measured taskbar, title-band, Start and menu-row target is at least 44 px (before: 32, 24, 28, 40,
34, 27); at 1280x800 with a mouse and at 390x844 every size is identical to before. Shots:
`os-briefs-2026-12-08/141/before/` and `os-briefs-2026-12-08/141/after/` (desk__, start__ and menu__ per viewport).
Brief 142 builds on the variant: use `touch:` in core CSS and the media query string in kit code.
Owner step: `node cli.ts imbatranim-os server` from vps-deploy.
