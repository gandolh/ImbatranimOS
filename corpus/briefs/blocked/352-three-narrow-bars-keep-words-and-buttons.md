# Brief 352: Three narrow bars keep their words and buttons

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** 337, which changes one string in the same file of Notepad

**Builder:** Sonnet: layout in three bars, no logic.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

Three apps have a bar that doesn't fit a phone or a narrow window. The Terminal loses its message and the button that
closes the search, Notepad's counts break into two rows in a bar of one, and the Media Player's volume knob lies on
the Fullscreen button. Each bar will keep what it says in one piece.

From the todo `what-the-briefs-of-2026-12-28-left`, three items. The first two were seen at 390 px, the third in a
small window.

**The Terminal.** The message with Reconnect and the search share one row
(`apps/add-ons/repl-interpreter/src/Terminal.tsx:633-717`). The search can't shrink: a field of 176 px and three
buttons (`:659-713`). So the message gets no width, and "Close search" is outside the window.

**Notepad.** The status line is 24 px high and holds five texts that may break
(`apps/add-ons/notepad/src/components/NoteEditor.tsx:931-952`).

**The Media Player.** At full volume half of the 12 px knob stands past the end of its track, and the next button is 4
px away (`apps/add-ons/media-player/src/components/TransportBar.tsx:232-243`). With the sound off, the knob lies on
the Mute button in the same way. The pictures of brief 334 have the volume at about 70 percent.

## The drawing

Today beside the proposal for each, light and dark.

1. **The Terminal at 390x844,** with a few lines of made-up output: the search open and the message "Session ended.
   Press Reconnect to come back to this shell.", then the search open while it tries again, with the line it has for
   that today, then each of the two alone.
2. **The Terminal at 1280x800,** in its first size of 700 px, with the search and the message. It looks as today. A
   second window in its smallest width, 400 px, looks as on the phone.
3. **Notepad at 390x844,** with a note of 7 lines and with one of 12,000 words and 68,000 characters, the cursor at
   line 1204.
4. **Notepad at 1280x800,** in its first size of 760 px, as today, and in its smallest width of 400 px.
5. **The Media Player at 1280x800 in a window of 360 px,** at full volume, at 70 percent and with the sound off. On a
   phone there is no volume control, so 390x844 isn't drawn.

## Decisions

All settled. None is open.

- **The Terminal's bar wraps.** The message with Reconnect is one line and the search the next, when both don't fit
  side by side. On its own line the search takes the whole width, and its field grows into it.
- **It goes by the width of the bar and not of the screen,** since a window on a large screen can be as narrow as a
  phone. Flex wrapping does that for the Terminal. Notepad uses a container query, as
  `apps/core/src/modules/settings/AppearanceSettings.tsx` does.
- **Notepad's texts never break.** When the bar gets narrow the characters go first, under 480 px, and then the words,
  under 400 px. Line and column, the number of lines and the switch for word wrap always stay. The two counts are the
  ones that a person can do without while typing.
- **The counts that go aren't shown elsewhere.** A wider window has them.
- **The knob gets room at both ends of its track:** 6 px, half its width. Then the gap to a button is the 4 px that
  all the buttons there have. The row gets 12 px longer and still fits a window of 360 px.
- **The room is the bar's and not the slider's.** The slider in `packages/ui/` is used in other places, where it looks
  right.
- **No word changes.**

## Files you OWN

- `apps/add-ons/repl-interpreter/src/Terminal.tsx` (the bar), `apps/add-ons/repl-interpreter/src/Terminal.test.tsx`
- `apps/add-ons/notepad/src/components/NoteEditor.tsx` (the status line)
- `apps/add-ons/media-player/src/components/TransportBar.tsx`,
  `apps/add-ons/media-player/src/components/TransportBar.test.tsx`
- `apps/core/e2e/mediaPlayer.spec.ts`, `apps/core/e2e/narrowBars.spec.ts` (new)

## Files you must NOT touch

- `packages/ui/`, `apps/add-ons/repl-interpreter/src/hooks/`, `apps/add-ons/repl-interpreter/src/ExtraKeys.tsx`,
  `apps/add-ons/media-player/src/components/TrackStage.tsx`

## What to do

1. Browser tests, seen to fail, in `apps/core/e2e/narrowBars.spec.ts`: the Terminal with the search open and an ended
   session, at 390 and 360 px and in a window of 400 px. The message has a width, and every button is inside the
   window and can be pressed. Notepad with 12,000 words at the same sizes: each text of the status line is one row
   high and inside the bar.
2. A browser test in `apps/core/e2e/mediaPlayer.spec.ts`, seen to fail: a window of 360 px at full volume and at none.
   The knob touches no button, and the row hasn't wrapped.
3. The three bars as drawn.

## Acceptance

- The built pages are captured beside the approved drawing, and the outcome names every difference.
- The first sizes of the three windows at 1280x800 look as before, except for the knob's room.
- Enter, Shift+Enter and Escape in the Terminal's search do what they did, and the focus stays in the field when the
  message comes or goes.
- When the bar gets a second line, the Terminal's text area fits the rest, and its last line can be seen.
- The browser tests of the Media Player and the new ones pass at all four sizes. `npm run check` exits 0. Deploy step:
  `server`, the owner's.
