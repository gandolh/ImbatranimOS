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

- [ ] At phone-390 and phone-360 each control meets its floor and the keys row scrolls; at desktop-1280 the sizes are
      today's.
- [ ] The new phone tests fail on today's code and pass after.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- Push imbatranim-apps to afd1bcc first (main pins it), `kit:sync` to 1ef946df (brief 162) if not done, then
  `node cli.ts imbatranim-os server` from vps-deploy.
