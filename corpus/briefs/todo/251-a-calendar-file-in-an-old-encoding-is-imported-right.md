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
