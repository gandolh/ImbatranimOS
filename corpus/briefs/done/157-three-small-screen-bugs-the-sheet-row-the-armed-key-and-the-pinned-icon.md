# Brief 157: Three small bugs: the sheet's empty row, an armed key after a failed paste, an icon under a pinned one

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: three narrow fixes, each with a test.

Filed 2026-12-11 from three items of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md).

## Context

1. **The phone's notification sheet has an empty row.** `NotificationSheet.tsx` puts `NotificationPanel` (`sheet`) inside
   the kit's `BottomSheet`, whose title row holds only the title and Close. The panel then adds its own toolbar row
   (`justify-end`: DND, Mark all read, Clear all), 52 px tall with nothing on its left half. On 390x844 that reads as an
   empty row between the title and the Do Not Disturb row.
2. **A failed clipboard read leaves Ctrl or Alt armed.** `Terminal.tsx` `paste()` returns from its `catch` before
   `pasteText()` reaches `releaseModifiers()`, so the next typed key still gets the armed modifier.
3. **A pin doesn't rerun the layout.** `Desktop.tsx` `place()` depends on the icon list and the desktop size only, so
   after a drag pins an icon the auto-placed icons stay where they were, and one can sit under the pinned icon until a
   reload or resize (seen by brief 136's builder: Browser at y=96 under a pinned Terminal at y=100).

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- 1: remove the empty row, keep the sheet's spacing tokens. The toolbar moves into the sheet's title row, beside Close:
  `BottomSheet` takes an optional `actions` slot (additive; no existing prop changes) and `NotificationActions` is the
  toolbar extracted from the panel. The tray popover keeps its title and toolbar row.
- 2: `paste()` lets go of the armed modifiers on every exit path, success or failure. The failure keeps the "Paste
  blocked" notice it already shows; nothing new is shown.
- 3: a pin reruns the auto-placement, so no auto-placed icon overlaps a pinned one; pinned icons never move. Un-pinning
  (Auto arrange) already reruns it.
- Each fix gets a test that fails on today's code.

## Steps

1. Sheet: a test that the sheet's title row holds DND, Clear all and Close; `actions` on `BottomSheet`;
   `NotificationActions` in `NotificationPanel.tsx`; `NotificationSheet` passes it. Walk 390x844 Apricot dark, before and
   after.
2. Terminal: a test that a failed read lets go of an armed Ctrl and still notifies; `releaseModifiers()` in the catch.
3. Desktop: a test that a drag that pins an icon over an auto-placed one moves the auto-placed icon off it and leaves
   the pinned one; a pin signature reruns `place()`. Walk 1280x800 Apricot light.

## Files you OWN

- `apps/core/src/shared/components/notifications/` (`NotificationPanel.tsx`, `NotificationSheet.tsx` and its test),
  `taskbar/Tray.test.tsx` (its mock), `packages/ui/src/components/BottomSheet.tsx`.
- `apps/add-ons/repl-interpreter/src/Terminal.tsx` and its test.
- `apps/core/src/shared/components/desktop/Desktop.tsx` and its test.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [ ] At 390x844 the sheet's title row carries DND, Mark all read, Clear all and Close; no row sits empty between the
      title and the list.
- [ ] A failed clipboard read leaves Ctrl and Alt unarmed.
- [ ] After a drag pins an icon, no auto-placed icon overlaps it, and the pinned icon keeps its place.
- [ ] Each new test fails before its change and passes after.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- imbatranim-apps must be pushed to afd1bcc first (ccdf0aae pins it), then `node cli.ts imbatranim-os server` from
  vps-deploy. `packages/ui` changed (`BottomSheet` `actions`): in imbatranim-apps, `npm run kit:sync -- <the imbatranimOS
  checkout> <the last kit commit>`.

## Outcome (2026-12-11, 1.580.0, ready for deploy)

Sheet: `BottomSheet` takes an optional `actions` slot beside Close; `NotificationActions` (DND, Mark all read, Clear all)
is extracted from the panel and `NotificationSheet` passes it, so the sheet has no toolbar row of its own; the tray
popover is unchanged. Terminal: `paste()` lets go of the armed modifiers in its catch (the success path already did, in
`pasteText`); the "Paste blocked" notice is unchanged. Desktop: a pin signature (`pinnedKey`) reruns `place()`, so
auto-placed icons leave a pinned icon's cells. Each new test failed on the old code and passes now. Walks in the dev
container: dragging Terminal onto Browser at 1280x800 Apricot light left four icons under the pinned one before and none
after; the sheet at 390x844 Apricot dark shows the toolbar in the title row after (I looked at both shots). No walk for
the Terminal fix: the Paste key shows only on touch screens and a shot cannot show an armed key. Shots:
`os-briefs-2026-12-08/three-bugs/before/`, `.../after/`, `pin.json`. Owner steps: push imbatranim-apps to afd1bcc; in
imbatranim-apps `npm run kit:sync -- <the imbatranimOS checkout> d14d7f5e` (the last kit commit); then
`node cli.ts imbatranim-os server` from vps-deploy.
