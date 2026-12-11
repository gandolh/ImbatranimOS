# Brief 155: The taskbar's buttons are 44 px wide under 380 px

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one class moved on six lines, judged on measured widths.

Filed 2026-12-11 from the second item of
[small-screen-leftovers-from-briefs-143-153.md](../../todos/small-screen-leftovers-from-briefs-143-153.md).

## Context

The taskbar's phone buttons carry `max-[380px]:w-[44px]` after `phone:w-[48px]`, so that a 360 px phone gets 44 px
buttons. It never applies: the `phone:` variant is `:root &` inside `@media (width < 600px)` (`apps/core/src/index.css`),
so `phone:w-[48px]` has the higher specificity and wins at every width. Start, Search, the tasks, the workspace button
and the tray's bell and volume stay 48 px wide at 360. The lines: `Taskbar.tsx` 179, 215 and 253, `Tray.tsx` 101,
`TrayVolume.tsx` 41, `WorkspacePips.tsx` 78. Measured on 1.573.0 at 360x640 with four windows open, the task strip is
41.9 px wide (Apricot dark), 40.1 (Classic dark).

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- The smallest change that wins the cascade: the same `:root &` selector carries the 380 px media query too, as a
  stacked `phone:max-[380px]:w-[44px]`. Check the computed widths, not the class names.
- Every place that carries the dead class gets the fix. Heights stay 48. Above 380 nothing changes.
- The first todo item (the strip narrower than one task) is the owner's call, asked on imbatranimOS-145: leave it.

## Steps

1. Add a Playwright check (`apps/core/e2e/taskbarWidth.spec.ts`) that measures Start, Search, a task, the bell and the
   workspace button at the `phone-360` and `phone-390` projects (44 and 48 px). See it fail on today's code.
2. Replace `max-[380px]:w-[44px]` with `phone:max-[380px]:w-[44px]` on the six lines.
3. Walk 360x640, 390x844 and 1280x800, Apricot dark and Classic dark, four windows open, before and after.

## Files you OWN

- `apps/core/src/shared/components/taskbar/` (Taskbar, Tray, TrayVolume, WorkspacePips), `apps/core/e2e/taskbarWidth.spec.ts`.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [ ] At 360 px wide every taskbar button measures 44 px wide; at 390 it measures 48; at 1280 nothing moved.
- [ ] The new e2e check fails before the change and passes after.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Outcome (2026-12-11, 1.575.0, ready for deploy)

`max-[380px]:w-[44px]` became `phone:max-[380px]:w-[44px]` on the six lines (Taskbar three, Tray, TrayVolume,
WorkspacePips). The stacked variant lands after `phone:w-[48px]` in the generated CSS, so it wins: measured in the dev
container, at 360x640 with four windows open Start, Search, a task and the bell are 44 px wide (were 48), in Apricot dark
and Classic dark. The task strip gained 16 px: 41.9 to 57.9 (Apricot dark), 40.1 to 56.1 (Classic dark); it is still
shorter than one 48 px task, which is the owner's call on imbatranimOS-145. At 390x844 every button stays 48 (strip 67.9
and 66.1) and at 1280x800 nothing moved. The new `apps/core/e2e/taskbarWidth.spec.ts` (phone-360 and phone-390) failed
at 360 on the old code (Start 48, wanted 44) and passes now. Prettier's class sorter moved one class on
`WorkspacePips.tsx`; no effect. Shots and numbers: `os-briefs-2026-12-08/380/before/` and `.../after/`, `before.json`,
`after.json`. Owner step: `node cli.ts imbatranim-os server` from vps-deploy (no kit change).
