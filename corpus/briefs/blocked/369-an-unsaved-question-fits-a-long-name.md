# Brief 369: A question about unsaved text fits a very long name

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** 366. It changes the same file.

**Builder:** Sonnet: classes on three components of the kit, with captures.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When a file with a very long name has unsaved text, the question before its window closes grows as wide as the name.
On a phone it is then wider than the screen, and its buttons can be out of reach. Brief 301 repaired this for the
other questions, and these two were left.

From the todo `what-the-drawings-of-27-december-found-beside`. Read in the code, not run.

- `UnsavedChangesDialog` has the name in its title and in its sentence
  (`packages/ui/src/components/UnsavedChangesDialog.tsx:22`, `:26` and `:30`). Nothing there lets a name without a
  space break.
- `FileConflictDialog` has the same two places (`packages/ui/src/components/FileConflictDialog.tsx:22` and `:24`). It
  asks when a file changed on the disk since it was opened.
- The title of the kit's `Dialog` has no rule for a long word, and its Close button may be squeezed
  (`packages/ui/src/components/Dialog.tsx:71-73`).

## Decisions

All settled. None is open.

- **The approved look of brief 301 holds here too:** a long name breaks anywhere, in the title and in the sentence,
  and the buttons stay on the screen. On a phone the box is 320 px wide, and on a desktop at most half the screen.
- **The title's rule goes into `Dialog`,** so every dialog with a name in its title has it. A title with spaces breaks
  where it does today.
- **The Close button keeps its size** beside a long title.
- **In the sentence only the two questions get the rule,** and not every dialog's content. Another dialog's columns
  could move otherwise.
- **A sentence that is higher than the room scrolls,** by 366.
- **An ordinary name looks as today.**
- **No word changes and no prop is new,** so the kit's shared version stays 1.

## Files you OWN

- `packages/ui/src/components/Dialog.tsx`: the title and the Close button, with
  `packages/ui/src/components/Dialog.test.tsx`
- `packages/ui/src/components/UnsavedChangesDialog.tsx`, `packages/ui/src/components/FileConflictDialog.tsx`

## Files you must NOT touch

- `packages/ui/src/components/ConfirmDialog.tsx`, `packages/ui/src/hooks/systemHooks.tsx`,
  `packages/ui/src/sharedKit.ts`, every place that opens a dialog

## What to do

1. Wait for the yes to the drawing.
2. Capture both questions with an ordinary name before the change, and Properties and Extract in Files, which have a
   title of the kit too.
3. Write the test in `Dialog.test.tsx` that a title may break anywhere and that Close keeps its width, and see it
   fail. The tests of `packages/ui` have no layout, so the rest is seen in the walk.
4. The classes in the three files.
5. Capture again.

## Acceptance

- In the dev container at 390x844 with touch and at 1280x800, Notepad has a made-up file with a name of 200 letters
  and unsaved text. Closing its window shows the question with all three buttons on the screen, and each can be
  pressed. The same for a file that was changed on the disk meanwhile.
- The page doesn't scroll sideways while a question is open.
- With an ordinary name both questions, and Properties and Extract, are the same before and after at both sizes.
- Captures beside the approved pictures, light and dark. The outcome names every difference.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## The drawing

Today beside the proposal, at 1280x800 and 390x844, light and dark. The picture of brief 301
(`design/301-a-question-with-a-long-name-fits-the-screen/`) stands beside them, because its look is the one that was
approved.

- **The question about unsaved text** with a name of 200 letters without a space, with Save, Don't Save and Cancel.
- **The same without Save,** "… has unsaved changes. Close without saving?", with its two buttons.
- **The question about a file that changed on the disk,** with the same name.
- **The first one with an ordinary name,** "shopping list.txt", to show that nothing moved.
