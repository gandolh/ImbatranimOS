# Brief 366: A dialog in a low window can be scrolled to its end

**Depends on:** none

**Builder:** Sonnet: one element of the kit's dialog, with a browser test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When the browser window is very low, a dialog cuts its content off and can't be scrolled. A phone on its side with the
keyboard open is about that low. The buttons at the end can then be out of reach.

From the todo `what-the-drawings-of-27-december-found-beside`. Seen on 2026-12-27: in a window 200 px high the Extract
dialog lost its first line and couldn't be scrolled.

The kit's `Dialog` has a greatest height (`packages/ui/src/components/Dialog.tsx:63`) and its content in a
`ScrollArea` (line 80). The scrolling part inside takes "all of the height", and a box that has only a greatest height
gives it nothing definite to take. So it grows as high as its content, and the box cuts it. Brief 301 measured the
same with the question dialog and made its message scroll by itself
(`packages/ui/src/components/ConfirmDialog.tsx:80`).

## Decisions

All settled. None is open.

- **The body scrolls as the question dialog's message does,** with the same classes: `custom-scrollbar min-h-0 flex-1
  overflow-y-auto`. It is measured and in use, and the kit then has one way for both.
- **The title band stays** and only the body scrolls, as `corpus/wiki/ui-conventions.md` says already.
- **The space around the content stays inside the scrolling part,** so an ordinary dialog gets no scrollbar.
- **The keyboard can scroll it.** Chrome and Firefox let Tab reach a scrolling part with no control in it. It then has
  the kit's focus ring, as `ScrollArea` draws it.
- **A dialog that fits keeps its size and look.** That is why there is no drawing.
- **`ScrollArea` itself isn't changed.** Everywhere else it stands in a box with a definite height.
- **No prop is new or changed,** so the kit's shared version stays 1. imbatranim-apps gets the change with its next
  copy of the kit.

## Files you OWN

- `packages/ui/src/components/Dialog.tsx`, `packages/ui/src/components/Dialog.test.tsx`
- `apps/core/e2e/lowWindow.spec.ts` (new)

## Files you must NOT touch

- `packages/ui/src/components/ScrollArea.tsx`, `packages/ui/src/components/ConfirmDialog.tsx`,
  `packages/ui/src/components/UnsavedChangesDialog.tsx`, `packages/ui/src/sharedKit.ts`, every place that opens a
  dialog

## What to do

1. Capture before the change, at 1280x800 and 390x844, light and dark: Power, the keyboard shortcuts, Extract,
   Properties and the Trash in Files, an event in the Calendar, and a prompt for a name.
2. Write the browser test and see it fail. In a window 200 px high, Power (Ctrl+Alt+End) scrolls to its Cancel button,
   which can be pressed, and back to its first button. The tests of `packages/ui` have no layout, so there a test can
   only say that the body is the part that scrolls and that the title isn't in it.
3. The change in `Dialog.tsx`. The body keeps its `data-dialog-body`, which the first focus goes by.
4. Capture again and compare.

## Acceptance

- The browser test passes at 1280 and at 390 px wide. It isn't part of `npm run check`: `docs/getting-started.md` says
  how it runs.
- In a window 200 px high, Extract shows its first line and its last button after scrolling, by the wheel, by a finger
  and by Tab.
- The captures of step 1 show the same dialogs in the same places before and after. The outcome names every
  difference. A dialog that was cut at that size may scroll now.
- The older tests of `Dialog.test.tsx` pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as written. The kit's `ScrollArea` left `Dialog.tsx`: the body is now the scrolling part, with the question
dialog's classes and `relative`, which the `ScrollArea` had, so that what is placed absolutely in a body scrolls with it.
With the keyboard it has a 2 px outline of the primary colour inside its edge, drawn over the content. Ready for deploy:
`server`, the owner's. imbatranim-apps gets the change with its next copy of the kit.

**Wider than the brief said.** A window didn't have to be low: Keyboard shortcuts was cut at 1280x800 and at 390x844.

**Captures** (built backend and web run natively as an ordinary user, Chrome with its scrollbars shown, both sizes,
light and dark: Power, Keyboard shortcuts, Extract, Properties, Trash, a Calendar event, the new folder's name).

- Keyboard shortcuts, both sizes: the same box, now with a scrollbar. The rows are 10 px narrower, and at 390 one line
  wraps at another word.
- Properties and Trash at 390: their content is wider than the screen and was cut on the right before too. It could be
  swiped sideways, and can still; a sideways scrollbar is now drawn, so each box is 10 px taller and starts 5 px higher.
- Everything else: the same box and place. At 1280 a few pixels of smoothing differ (at most 15 of 255), and Properties
  shows another creation time, from the other run's file.

**A window 200 px high.**

- A mouse at 1280: the wheel shows Extract's first line and its last button. Tab reaches the buttons and shows the last
  one; the first line is what the dialog opens on, and the arrow keys bring it back, Tab alone doesn't.
- A phone at 390 with the keyboard's room freed: the wheel and a finger show both ends, Tab the last button. On New
  folder, whose focused field makes the app itself see a keyboard, Create is whole.
- A touch screen with the taskbar shown (a phone or a tablet, no keyboard): **not met.** The dialog keeps 56 px clear
  above and below, so it is 72 px high and its body shows about 13 px. It scrolls, but no whole line or button fits.
  That cap is older than this brief and was not changed.

**Tests.** `lowWindow.spec.ts` (Power by the wheel; Keyboard shortcuts by Tab and End) failed 4 of 4 before and passes
at 1280 and 390. No emulation shows a phone's keyboard, so at 390 the test sets the dialog's kept room to nothing and
hides the taskbar itself. `Dialog.test.tsx` has one new test; the older ones are unchanged.

`floor.spec.ts` changed by one step, outside the brief's files: it went Shift+Tab, then Tab, and expected Close again,
which held while Close was the only tab stop of Keyboard shortcuts. The list is a second stop now, so it goes Tab, then
Shift+Tab. Shift+Tab on Close stays on Close; Tab is the way to the list.

The other browser checks of dialogs (`shortcuts`, `filePicker`, `handRolled`, `floor`) have failures that the build
without this change has too.

Checks: `check:fast`, the unit tests of `packages/ui`, `apps/core`, `file-manager` and `calendar`, `format:check`,
`check:conventions` and `corpus/lint.sh`. The full gate was the controller's.

Not checked here: Firefox, Safari (which may not let Tab reach a scrolling part), a real phone with its keyboard, and
the dev container or built image.
