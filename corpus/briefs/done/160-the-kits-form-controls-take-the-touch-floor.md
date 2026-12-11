# Brief 160: The kit's form controls take the 44 px touch floor

**Depends on:** brief 142 (the touch-only query and the `min-h-target` class it uses).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: four small class changes in the kit and Settings, each with a component test.

Filed 2026-12-11 from the "The kit's form controls stay under 44 px on touch" item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md).

## Context

Brief 142 gave the kit's `Button`, `Toggle` and `Tab` a 44 px floor on touch-only screens and left four controls
under it: `Input` (`packages/ui/src/components/Input.tsx`, 23 to 29 px), the `Select` trigger (`Select.tsx`, 32 px),
`Checkbox` (`Checkbox.tsx`, a 16 px box in a 13 px-high row) and Settings' Mode and Accent radio cards
(`apps/core/src/modules/settings/AppearanceSettings.tsx`, `h-[40px]`; under 600 px they are already 48 px).

## Decisions

All settled, none open. The controller's calls (2026-12-09 ruling, 2026-12-11 scope):

- On touch-only screens `Input` and the `Select` trigger are at least 44 px tall (`min-h-target`).
- `Checkbox` gets a 44x44 px hit target, an invisible extended area (a pseudo-element centred on the box, so the
  layout does not move), with its visible box at 20 px on touch.
- Settings' Mode and Accent cards are at least 44 px tall on touch.
- All use brief 142's inline query exactly as written there, `[@media(hover:none)_and_(pointer:coarse)]:`; no new copy
  of the query. Mouse sizes stay as today.
- A kit change ships through `kit:sync`; no prop is added, so `SHARED_KIT_VERSION` stays 1.
- Not in this brief: the other items of the todo (the touch-only query copies, the hand-rolled controls).

## Steps

1. Tests that fail on today's code: `Input.test.tsx`, `Select.test.tsx`, `Checkbox.test.tsx`, and one for the cards in
   `AppearanceSettings.test.tsx`.
2. Change `Input.tsx`, `Select.tsx`, `Checkbox.tsx` and `AppearanceSettings.tsx`.
3. Walk 390x844 Apricot dark before and after (Settings, and an app with an Input), and Settings at 1280x800 after.

## Files you OWN

- `packages/ui/src/components/Input.tsx`, `Select.tsx`, `Checkbox.tsx` and their tests.
- `apps/core/src/modules/settings/AppearanceSettings.tsx` and its test.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [ ] On a touch-only screen `Input` and the `Select` trigger measure at least 44 px, the `Checkbox` hit area 44x44
      with a 20 px box, and Settings' radio cards at least 44 px.
- [ ] At 1280x800 with a mouse Settings is unchanged.
- [ ] The four new tests fail on today's code and pass after.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- imbatranim-apps must be pushed to afd1bcc first (main pins it), then in imbatranim-apps `npm run kit:sync --
  <the imbatranimOS checkout> <this brief's code commit>` (it covers brief 157's d14d7f5e too), then
  `node cli.ts imbatranim-os server` from vps-deploy.

## Outcome (2026-12-11, 1.587.0 to 1.588.0, ready for deploy)

On a touch-only screen, spelled with brief 142's inline query, the kit's `Input` and `Select` trigger are at least 44 px
tall, the `Checkbox` draws a 20 px box inside an invisible 44x44 hit area (a centred pseudo-element, so the layout does
not move) and Settings' Mode and Accent cards are at least 44 px tall. Mouse sizes are unchanged. No prop changed, so
`SHARED_KIT_VERSION` stays 1; imbatranim-apps syncs the kit to `37d1bbeb`.

Four new tests (Input, Select, Checkbox, Settings' cards) failed on the old code and pass. Measured in the dev container
in Apricot dark: at 390x844 `Input` 31.8 to 44, `Select` 31.8 to 44, `Checkbox` box 13 to 20 with a 44x44 hit area; the
cards are 48 px under 600 px already, and at 768x1024 they went 40 to 44. At 1280x800 Settings is as before (cards 40,
`Select` 27.8). Shots, read: `os-briefs-2026-12-08/kit-forms/` (`before`, `before768` and `after`, `after768`, `after2`
at 390x844 and 768x1024; `after1280` desktop; `after2` is final for the checkbox).

Not touched: Settings' "Find a file type" field (26.5 px on touch) is hand-rolled, so it stays under the todo's
hand-rolled controls item.

Owner steps: push imbatranim-apps to afd1bcc (main pins it); in imbatranim-apps `npm run kit:sync -- <the imbatranimOS
checkout> 37d1bbeb` (covers brief 157's d14d7f5e); `node cli.ts imbatranim-os server` from vps-deploy.
