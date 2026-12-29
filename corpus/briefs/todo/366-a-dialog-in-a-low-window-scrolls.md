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
