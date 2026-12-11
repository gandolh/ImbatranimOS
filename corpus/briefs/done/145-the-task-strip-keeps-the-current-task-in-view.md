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

## Outcome (2026-12-10, 1.562.0, ready for deploy, one acceptance line not met)

`taskStrip.ts` holds the math: `scrollToShow` places the focused task whole in view, 16 px clear of a fade where the
strip has room and centred where it has not (a strip narrower than the task shows its middle, where the icon is), and
`cutEnds` names the ends with tasks past them. `Taskbar.tsx`'s `useTaskStrip` runs it whenever focus moves or a task
comes or goes, with `motion-safe:scroll-smooth`, and fades each cut end with the house `mask-image` fade, 16 px or 15%
of a narrow phone strip. The new `taskStrip.test.ts` and the Taskbar cases (focusing the fourth window scrolls its
task into a 61 px strip; the cut end fades) failed on the old code, then passed.

Walked with Notepad, Calculator, Clock and Paint open, in a cloud session (backend and Vite on the host): at 390x844
the focused task is now whole after focus moves either way (Paint's at scroll 131 of 131, Notepad's at 0), where
before the fourth task's sat past the edge after it opened; the cut end fades, in Apricot dark and Classic dark. At
1280x800 four tasks fit and nothing changes. **Not met at 360x640 and 768x1024:** the strip there is narrower than one
task, 35 px for a 48 px phone task and 36 to 43 px for a 94 to 110 px tablet task (the tablet's 44 px pips since brief
141 leave it less than brief 129 measured), so the focused task is centred and shows its middle (the icon on the phone,
"ntitl" on the tablet) but cannot be whole. Widening the strip changes the approved taskbar layout, which this brief
leaves alone; the owner's call 1 (a windows button with a sheet) is the fix, and the numbers are in
[the leftovers todo](../../todos/small-screen-leftovers-from-briefs-143-153.md). Also seen: under 380 px
`max-[380px]:w-[44px]` loses to `phone:w-[48px]` (the `phone:` variant is `:root &`), so Start, Search and the tasks
stay 48 px wide where 44 was meant. Shots: `/tmp/claude-0/s/062583162090/scratchpad/shots/145/before/` and
`.../145/after/` (`taskbar4__` and `taskbar-fourth__<viewport>__<look>.png`). brief-board was not updated: it is not
installed in this session. Owner step: `node cli.ts imbatranim-os server` from vps-deploy.
