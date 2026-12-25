# Brief 251: A calendar file in an old encoding is imported with its letters

**Depends on:** none.

**Builder:** Sonnet: one call changed, with its test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

An `.ics` file from an old Windows program imports with replacement signs in the titles. The events are saved like
that, so the right letters are gone from the calendar until somebody types them again.

`handleImport` decodes the file as UTF-8 only (`apps/add-ons/calendar/src/Calendar.tsx:181`) and hands the text to
`icsToEvents` (`apps/add-ons/calendar/src/ics.ts`). The standard asks for UTF-8, so only old programs write anything
else. Read in the code, not run.

## Decisions

All settled. None is open.

- **The import takes the kit's `decodeFileText`,** which reads UTF-8, and windows-1250 for a file that isn't UTF-8 and
  has no NUL byte. Brief 229 settled that for text files.
- **A byte order mark at the start is taken off,** because `decodeFileText` keeps it and today's decoder doesn't.
  Otherwise the first line would no longer be `BEGIN:VCALENDAR`.
- **Export stays UTF-8.**
- **Stored data stays as it is.** Events that were imported with wrong letters aren't looked for or changed.

## Files you OWN

- `apps/add-ons/calendar/src/Calendar.tsx` (`handleImport`), `apps/add-ons/calendar/src/ics.test.ts` or a new test
  beside it

## Files you must NOT touch

- `apps/add-ons/calendar/src/ics.ts`, `packages/ui/`, the backend

## What to do

1. Put bytes to text into one small function, so it can be tested without the page. Failing test: an `.ics` in
   windows-1250 with the title "Ședință" as that encoding writes it (`Şedinţă`).
2. The same file in UTF-8, with and without a byte order mark, gives what it gives today.

## Acceptance

- In the running desktop, an invented `.ics` made with `iconv -t windows-1250` imports with its letters, and the
  message counts the same events as for the UTF-8 file.
- On a throwaway home, the events that were in the calendar before the import are the same rows after it.
- The existing tests of the Calendar pass unchanged.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-25)

Built as written, 1.775.0. An `.ics` file from an old Windows program is imported with its letters. Ready for deploy
(`server`).

- **Where things are.** `icsText.ts` turns the bytes into text, and `handleImport` calls it. A byte order mark comes off
  there, before the parser sees the text.
- **One rule more than the brief has.** A calendar file folds its long lines, and some programs cut a UTF-8 letter in two
  there. Such a file isn't UTF-8 as it is, so `decodeFileText` alone would read all of it as windows-1250 and every letter
  would be wrong, where only the cut one was before. `icsText` therefore makes the lines whole before it calls a file old.
  The cut letter is right now too.
- **Tests first:** 4 of 6 failed on the old decoding: the old file, the old file with a folded line, and the cut letter with
  both kinds of line break. The UTF-8 file, with and without a byte order mark, passed and still does. Each rule was
  then broken once and seen by a test: the byte order mark kept, the lines not made whole, one kind of line break only, a
  tab not taken. The tests that were there pass unchanged.
- **By hand in the running desktop,** on a throwaway home that held one event: the file from `iconv -t WINDOWS-1250` came in
  with replacement signs before, and with its letters now. The message says "2 events imported" for it and for its UTF-8
  twin. Every event that was there before an import was the same row after it.

The full `npm run check` ran once in the dev container, with the code of briefs 245, 244, 250 and this one: exit 0.
