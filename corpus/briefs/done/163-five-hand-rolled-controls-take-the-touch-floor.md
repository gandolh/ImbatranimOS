# Brief 163: Five hand-rolled controls take the 44 px touch floor

**Depends on:** brief 142 (the inline touch-only query and `min-h-target`), brief 160 (the `before:` hit-area pattern),
brief 162 (the kit's `useTouchOnly`, not needed here).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: five small class changes and one e2e spec.

Filed 2026-12-11 from the "Hand-rolled controls still small on touch" item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md), plus the
"Find a file type" field brief 160's builder noted. A second brief takes System Monitor, the Code Editor and the
Terminal keys.

## Context

Five controls are not kit controls and sit under 44 px on a touch screen: the Month, Week and Agenda switch
(`apps/add-ons/calendar/src/Calendar.tsx`), Notepad's "or start a new file in a new window" link
(`apps/add-ons/notepad/src/Notepad.tsx`), the capture rows in Snipping Tool (`components/CaptureLauncher.tsx`), the
System Log rows (`apps/add-ons/logs/src/Logs.tsx`, `Row`) and Settings' "Find a file type" field
(`apps/core/src/modules/settings/DefaultAppsSettings.tsx`). Measured at 390x844 before the change: 22.5, 18, 35,
38.5 and 28.5 px.

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- On touch-only screens each reaches 44 px: the switch buttons, rows and field at least 44 px tall, the Notepad link a
  44 px hit area (a centred `before:` pseudo-element, as Checkbox in brief 160) that does not move the layout.
- Mouse sizes stay exactly as today. Mechanism: the inline variant `[@media(hover:none)_and_(pointer:coarse)]:` as in
  briefs 142 and 160; no new copy of the query. Nothing is swapped for a kit control (none is a drop-in with the same
  look).
- Test: one e2e spec, `apps/core/e2e/handRolled.spec.ts`, at phone-390 (heights, and a hit test for the link) and
  desktop-1280 (today's mouse heights, recorded before the change).

## Steps

1. Write the spec, record the desktop heights, and see the five phone tests fail.
2. Add the classes to the five files.
3. Walk Calendar and System Log at 390x844 Apricot dark, before and after.

## Files you OWN

- The five files above and `apps/core/e2e/handRolled.spec.ts`.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [x] At phone-390 each control measures at least 44 px (the link's hit area too); at desktop-1280 the sizes are
      today's.
- [x] The five phone tests fail on today's code and pass after.
- [x] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- Push imbatranim-apps to afd1bcc first (main pins it), `kit:sync` to 1ef946df (brief 162) if not done, then
  `node cli.ts imbatranim-os server` from vps-deploy.

## Outcome (2026-12-11, 1.597.0, ready for deploy)

Calendar's switch, Notepad's link (44 px centred `before:` hit area), Snipping Tool's rows, System Log's rows and
Settings' find field (its input) take `min-h-target` through the inline touch-only variant. At 390x844 they went
22.5, 18, 35, 38.5 and 28.5 px to at least 44. The desktop heights, recorded first, are 21.5, 31, 36.5 and 24.5 px
(the todo's figures were touch ones) and are unchanged. The five phone tests failed on the old code and pass.
Shots, read: `os-briefs-2026-12-08/handrolled-a/after2/` (before: `before2/`). Not taken: System Monitor, the Code Editor
and the Terminal keys, left for the second brief.

Owner steps: push imbatranim-apps to afd1bcc; `kit:sync` to `1ef946df` if not done; `node cli.ts imbatranim-os server`.
