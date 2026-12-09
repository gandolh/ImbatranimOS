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

## Outcome (2026-12-09, 1.552.0 to 1.553.0, ready for deploy)

On a touch-only screen (`(hover: none) and (pointer: coarse)`, spelled inline in kit code) the kit's `Button`, `Toggle`
and `Tab` are at least 44 px tall. An icon-only `Button` (one element child) and a `Toggle` that draws itself are 44 px
wide too, with the icon centred, so an app's `h-5 w-5` still grows. Two exceptions keep a row's own widths: an icon key
that sets its own `min-w-*` (Terminal's equal-width extra keys) and a `Toggle` drawn as a kit `Button`, which takes the
Button's rule. A coarse pointer raises `text-nano`, `-micro` and `-tiny` to 12 px in core's `index.css`, beside label,
control and body.

The kit `Tooltip` opens on keyboard focus only while no touch is in play. A touch or pen press, or a touch-only screen
before any key, keeps the focus a tap gives, or a closing dialog or a just-opened window hands over, from opening a
tooltip. Tab, or any key outside a text field, counts as the keyboard again. On today's code Paint opened at 390x844
with its "New canvas" tooltip over the title band; it no longer does.

What the rule broke, mended:
- System Monitor's End is a kit icon button, 44x44 on touch, and keeps its 13 px box with a mouse.
- Calendar's footer note wraps whole.
- Paint's tool column widens to the 44 px tools on touch.
- Calculator's memory row (MC, MR, M+, M−, Tape, Copy) is 44 px on touch, as brief 146 expects.
- System Log, Diff and Paint already wrap their toolbars; Browser's fits.

`SHARED_KIT_VERSION` stays 1, since no prop changed. imbatranim-apps syncs the kit to `01d12239`.

Tests: Button, Toggle and Tab touch floors (class tests, as brief 141's) and three Tooltip cases. Nine of the ten new
tests failed on the old code, then passed. The tenth (a tapped trigger) passes on both, since Chrome and jsdom give a
tapped button no focus ring.

Walk:
- Where: the dev container, the 17 apps' main screens (System Monitor on Processes).
- Sizes: 390x844 and 768x1024 by touch in Apricot light, 390x844 by touch in Classic dark, 1280x800 with a mouse.
- Touch, every app: no text under 12 px (before, 8 to 10 px in nine apps). Every kit `Button`, `Toggle` and `Tab`
  measured is at least 44 px; icon buttons are 44x44.
- Touch: no new clipped, sideways-scrolling or out-of-reach control. Paint tapped (Brush, New canvas, Pencil, and three
  dialogs closed) shows no tooltip at either size or look.
- 1280x800: every control's box, relative to its window, and every window's size are as before (all 17 apps in
  `142/after/`, the three below again on the final code). Paint's hidden 1x1 radio inputs report a different offset
  on every run, before and after alike.

Shots, read:
- Before: `os-briefs-2026-12-08/142/before/` (1280x800 Apricot light, 390x844 and 768x1024 touch) and
  `142/before-dark/` (390x844 Apricot dark); Paint's open-time tooltip in `142/before-tip/`.
- After, on the final code: `142/final-acc/` (1280x800 Apricot light) and `142/final-acc-dark/` (390x844 Apricot
  dark) for Calculator, System Monitor's Processes and Calendar; `142/final/` (all 17 apps, 390x844 and 768x1024
  Apricot light) and `142/final-classic/` (390x844 Classic dark).

Left under 44 px on touch, so the first Acceptance line is met for `Button`, `Toggle` and `Tab` only:
- Kit `Input` fields: 23 to 29 px. Kit `Select` triggers: 32 px. Kit `Checkbox`: 13 px. Settings' radio cards: 40 px.
- Hand-rolled controls: Calendar's Month, Week and Agenda; System Monitor's tabs and filter; the Code Editor's File,
  Edit and View; Snipping Tool's rows (35 px); System Log's rows (39 px); Notepad's "or start a new file" link.
- Paint's swatches belong to brief 140. Files' tree and headers belong to brief 135. Terminal's extra keys (41x44)
  are unchanged.

Owner steps: `node cli.ts imbatranim-os server` from vps-deploy, then in imbatranim-apps `npm run kit:sync --
<the imbatranimOS checkout> 01d12239`.
