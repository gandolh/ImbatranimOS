# Brief 142: The kit's controls and type grow on a touch screen, and a tap opens no tooltip

**Depends on:** brief 141 (the touch-only variant and test it adds).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: a kit-wide rule that reaches all 17 apps, each walked after it.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix A5 (rank 11 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

Every app's kit controls are mouse-sized on a touch screen: a `Button` of size `sm` is 25 px, an icon button
20 px (`h-5 w-5 p-0`, rule 15), tab rows 25 to 28 px, Clock's weekday `Toggle`s 20 px. Type under the floor is the kit
apps' `text-nano`, `-micro` and `-tiny` (8, 9 and 10 px), which a coarse pointer does not raise as it raises label,
control and body: System Monitor's "peak" at 8 px, Calendar's footer note, Notepad's hint, Snipping Tool's hints,
System Log's status line and Calculator's MC and MR at 10. The kit `Tooltip` opens on focus, so a tap leaves it open
(Paint's title band). System Monitor's End is a bare 13 px `<button>` (`components/ProcessTable.tsx`). Calendar's
footer note is two lines in a one-line band at 390, cut.

Shots: `shots/phone-390-dark/app-calculator.png`, `shots/phone-390-dark/app-system-monitor-dialog.png`,
`shots/phone-390-dark/app-calendar.png`; the per-app numbers are on the research page.

## Decisions

None of them is open.

- **Sizes:** on a touch-only screen the kit's `Button`, `Toggle` and tab triggers have a 44 px minimum height and an
  icon button a 44 px minimum width. Minimums, so an app's `h-5 w-5` still grows.
- **Type:** on a coarse pointer `text-nano`, `-micro` and `-tiny` rise to 12 px, beside the label, control and body
  rises already in `index.css`.
- **Tooltips:** a tap on a touch-only screen opens no tooltip; keyboard focus still does.
- **What the rule breaks, this brief mends:** a toolbar that then overflows wraps, as System Log's already does;
  Calendar's footer note wraps whole; System Monitor's End becomes a kit icon button so the rule reaches it.
- **The kit's version:** no prop is added, so `SHARED_KIT_VERSION` stays 1; the outcome names the commit
  imbatranim-apps syncs to.

## Files you OWN

- `packages/ui/src/components/` (`Button.tsx`, `Toggle.tsx`, `Tabs.tsx`, `Tooltip.tsx`), `packages/ui/src/theme.css`,
  `apps/core/src/index.css` (the type rise), `system-monitor/src/components/ProcessTable.tsx`, Calendar's footer, any
  app toolbar that must wrap, their tests.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- Files (brief 135), Paint's layout (brief 140) and Calculator's keypad (brief 146) beyond what the rule itself
  changes.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Tests in the kit: the touch-only minimums on `Button`, `Toggle` and a tab; a tap opens no tooltip.
2. Build the rule and the type rise.
3. Walk all 17 apps' main screens at 390x844 and 768x1024 by touch and 1280x800 with a mouse; fix what overflows.

## Acceptance

- [ ] On a touch-only screen no kit control in the 17 apps is under 44 px, and no text is under 12 px.
- [ ] At 1280x800 with a mouse no app moved.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of Calculator, System Monitor's
      Processes and Calendar, read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.
