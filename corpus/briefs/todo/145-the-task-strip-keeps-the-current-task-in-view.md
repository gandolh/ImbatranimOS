# Brief 145: The task strip keeps the current task in view and shows where it is cut

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: a scroll into view and a fade in the taskbar.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S9 (rank 14 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

Part 1: with four windows the phone's task strip is 68 px wide at 390 and 42 at 360: one task whole, the next cut at
the edge, the rest past a sideways scroll with no cue, and the current window's task out of view. At 768 the strip
scrolls too (444 px in 166). At 1024x600 four tasks fit (`apps/core/src/shared/components/taskbar/Taskbar.tsx`).

Shot: part 1's `os129-walk/shots/taskbar__360x640__apricot-dark.png`.

## Decisions

None of them is open.

- **The current task in view:** when focus moves to another window, its task scrolls into view in the strip.
- **A fade at a cut edge:** the house `mask-image` fade, as Start's list has, on whichever end has more tasks past it.
- **The strip stays as approved;** a windows button with a sheet is the owner's call 1 and not this brief's.

## Files you OWN

- `apps/core/src/shared/components/taskbar/Taskbar.tsx` and its test.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The phone taskbar's layout approved on 2026-11-13.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test: focusing the fourth window scrolls its task into the strip's view.
2. Build the scroll and the fade.
3. Walk with four windows at 360x640, 390x844 and 768x1024.

## Acceptance

- [ ] The focused window's task is whole in the strip at every viewport above, and a cut end fades.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark with four windows open, read, in a
      scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
