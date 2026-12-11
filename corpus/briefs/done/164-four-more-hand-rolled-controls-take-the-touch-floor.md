# Brief 164: Four more hand-rolled controls take the 44 px touch floor

**Depends on:** brief 163 (the same mechanism and spec), brief 142 (the inline touch-only query and `min-h-target`).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: four small class changes and additions to one e2e spec.

Filed 2026-12-11 from the "Hand-rolled controls still small on touch" item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md), the part
[brief 163](../done/163-five-hand-rolled-controls-take-the-touch-floor.md) left.

## Context

Four hand-rolled controls sit under 44 px on a touch screen: System Monitor's tabs
(`apps/add-ons/system-monitor/src/SystemMonitor.tsx`, 25 px) and its filter field
(`components/ProcessTable.tsx`, 16 px), the Code Editor's File, Edit and View
(`apps/add-ons/code-editor/src/components/MenuButton.tsx`, 25 px), and the Terminal's extra keys
(`apps/add-ons/repl-interpreter/src/ExtraKeys.tsx`), which stay 41 px wide because `min-w-0 flex-1` skips the icon
Button's width floor.

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- On touch-only screens the tabs and menu buttons are at least 44 px tall, the filter field 44 px tall, and each extra
  key at least 44 px wide. When the row cannot fit every key at 44, it scrolls sideways rather than shrinking a key.
- Mouse sizes stay exactly as today. Mechanism as brief 163: the inline
  `[@media(hover:none)_and_(pointer:coarse)]:` variant; no new copy of the query. The extra-keys row only exists on
  touch-only screens, so its keys take `min-w-target` plainly.
- Test: the four controls join `apps/core/e2e/handRolled.spec.ts` (phone-390 and phone-360 touch, desktop-1280 mouse
  sizes recorded before the change).

## Steps

1. Add the tests, record the desktop sizes, see the phone tests fail.
2. Add the classes to the four files.
3. Walk System Monitor and the Terminal at 390x844 Apricot dark, before and after.

## Files you OWN

- The four files above and `apps/core/e2e/handRolled.spec.ts`.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [x] At phone-390 and phone-360 each control meets its floor and the keys row scrolls; at desktop-1280 the sizes are
      today's.
- [x] The new phone tests fail on today's code and pass after.
- [x] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- Push imbatranim-apps to afd1bcc first (main pins it), `kit:sync` to 1ef946df (brief 162) if not done, then
  `node cli.ts imbatranim-os server` from vps-deploy.

## Outcome (2026-12-11, 1.600.0, ready for deploy)

System Monitor's tabs and filter field, the Code Editor's File, Edit and View and the Terminal's extra keys take the
floor through the inline touch-only variant (the keys row: `min-w-target` plus `overflow-x-auto`, so at 360 and 390 px
the row scrolls and the last key, Paste, sits partly off the edge). Phone heights before: 24.5, 15 (input), 25.25 and
41.3 px wide; all at least 44 after. Desktop sizes, recorded first (23.5, 15 and 21.25 px), are unchanged. The three new
phone tests failed on the old code and pass at phone-390 and phone-360. Shots, read:
`os-briefs-2026-12-08/handrolled-b/after/` (before: `before/`).

Owner steps: push imbatranim-apps to afd1bcc; `kit:sync` to `1ef946df` if not done; `node cli.ts imbatranim-os server`.
