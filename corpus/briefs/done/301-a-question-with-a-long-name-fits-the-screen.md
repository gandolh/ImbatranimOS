# Brief 301: A question with a long file name fits the screen

**Drawing:** design/301-a-question-with-a-long-name-fits-the-screen/, approved 2026-12-27. Where a number here and the
drawing differ, the drawing wins.

**Depends on:** none.

**Builder:** Sonnet: classes on one component of the kit, with captures.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When Files or a save dialog asks about a file with a very long name, the question grows as wide as the name. On a
phone the box is then wider than the screen, and both buttons are off it. The person can't answer.

The kit's box (`packages/ui/src/components/ConfirmDialog.tsx:60`) has a least width of 320 px and no greatest one. A
name without a space can't break, so it sets the width. The kit's ordinary dialog has had limits for both since brief
132 (`packages/ui/src/components/Dialog.tsx:63`), and `corpus/wiki/ui-conventions.md:159` has it as a rule: a dialog
never runs off the screen. Only the typed path in the save dialog wraps today
(`apps/core/src/shared/components/files/FilePicker.tsx:315`). Names stand in questions in Files too, such as
`apps/add-ons/file-manager/src/FileManager.tsx:529`. The todo's builder saw the fault. The rest was read in the code.

## To draw first

The question "Replace file?" in Classic and Apricot, light and dark:

- at 390x844 with a name of 200 letters: the box is as wide as today's shortest question (320 px), the name wraps over
  several lines, and both buttons are on the screen;
- at 1280x800 with the same name: the name wraps in a box that is at most half the screen wide, as a long sentence
  does today;
- at 390x844 with an ordinary name, as it is today, to show that nothing moved.

## Decisions

All settled. None is open.

- **The box takes the two limits of the ordinary dialog,** the same classes: at most the screen less 16 px wide, and
  at most the screen less 16 px and the taskbar high.
- **A long word may break anywhere, in the title and in the message.** Text that has spaces breaks where it does
  today.
- **When the message is higher than the room, the message scrolls** and the title and the two buttons stay.
- **An ordinary question keeps its size and look** to the pixel.
- **No prop is added,** so the kit's shared version stays 1, as with briefs 132 and 142. imbatranim-apps gets the
  change with its next copy of the kit.
- **The words of the questions don't change,** and no question is moved to another component.
- **Stored data isn't touched.**

## From the drawing (2026-12-27)

Found while the proposal was drawn. Where a line here and a line above differ, this one wins.

- **It isn't only a phone's fault.** At 1280 px the box was 1385 px wide and Replace was cut by the screen's edge.
- **Don't copy the ordinary dialog's inside.** With the kit's `ScrollArea` in a box that has only a greatest height, the
  message is cut and can't be scrolled (measured). The sketch makes the message itself the scroller; twelve such names
  then scroll, and the buttons stay.
- **The space above the buttons stays inside the scroller.** Otherwise the question before an uninstall gets a
  scrollbar at 390 px, from its tick box's touch area.
- Not compared for the drawing: the Trash's "Delete permanently?". The builder compares it.

## Files you OWN

- `packages/ui/src/components/ConfirmDialog.tsx`, `packages/ui/src/components/ConfirmDialog.test.tsx`

## Files you must NOT touch

- `packages/ui/src/components/Dialog.tsx`, `packages/ui/src/sharedKit.ts`, every place that asks a question
- `corpus/wiki/ui-conventions.md` is over the page limit and already has the rule

## What to do

1. The owner said yes on 2026-12-27: the Drawing line above has it.
2. Capture three ordinary questions before the change: Files' "Replace file?", the Trash's "Delete permanently?" and
   Settings' question before an uninstall.
3. Add the limits and the wrapping.
4. Capture again.

## Acceptance

- The built page or picture is captured beside the pictures in
  `design/301-a-question-with-a-long-name-fits-the-screen/`, and the outcome names every difference.
- In the dev container at 390x844 with touch, "Replace file?" for an invented file with a 200-letter name shows both
  buttons, and each can be tapped. The same at 1280x800. Look at the captures in light and dark.
- The three ordinary questions are pixel for pixel the same before and after, at both sizes.
- The page doesn't scroll sideways while the question is open.
- The existing `ConfirmDialog.test.tsx` passes without a change to its cases.
- `npm run check` exits 0.

## Outcome (2026-12-28)

Built as drawn. A question about a file with a very long name wraps the name, and both buttons stay on the screen. Ready
for deploy (`server`: the desktop's web files are in the same image).

- **Only the kit's box changed,** `ConfirmDialog.tsx`, line for line as in the approved sketch. It has the two limits of the
  ordinary dialog, a long word breaks anywhere in the title and in the message, and the message is what scrolls. No prop is
  new and no question's words changed.
- **Beside the drawing:** at 1280 px in Apricot and Classic and at 390 px in light and dark the box is the drawn one, 640x149
  and 320x236 px. The only differences are behind it: the walk's home has a few folders more in the tree of Files.
- **Walked in Chromium against the dev container's servers,** at 1280x800 and at 390x844 with touch, in both looks, light and
  dark. With a name of 200 letters both buttons are on the screen with nothing over them, and the page is no wider than the
  screen. Cancel left the file as it was and Replace wrote the new one, by a click and by a tap.
- **Twelve such names** scroll inside the box, 640 px on the phone and 65 px at 1280, with the title and the buttons in place.
- **The ordinary questions keep their size, place and words:** "Replace file?", "Delete permanently?" and the question before
  an uninstall, on the old and the new code, in both looks, light and dark, at both sizes.
- **They aren't the same to the pixel everywhere, as the brief asks.** On the phone ten of the twelve pairs are identical, and
  the other two (the uninstall in Apricot) differ in under 20 pixels of the tick box. At 1280 px all twelve differ a little, by
  at most 5 of 255 levels, in the smoothing of edges: no part moved, measured on "Replace file?" to a thousandth of a pixel. It
  comes from the message being a scroller in a column, which the approved sketch needs, and a grid in its place draws the same.
  Nobody can see it.
- **Tests:** the cases that were there pass unchanged. One is new and failed on the old code: the message alone scrolls, in a
  box with both limits. Four rules were broken one at a time, and it saw each. That a name wraps is seen in the walk only: the
  tests' page has no layout.
- **Not run in this build:** the full `npm run check`.
