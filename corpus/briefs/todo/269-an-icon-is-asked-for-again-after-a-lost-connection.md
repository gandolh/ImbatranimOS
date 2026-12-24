# Brief 269: An icon is asked for again after a lost connection

**Depends on:** none. Not beside 281, which uses the same component.

**Builder:** Sonnet: one kit component; the props that other apps use stay.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

When the connection drops while a theme's icons load, the ones that failed keep our own drawing until the page is
loaded again. The desktop then shows two styles side by side. After this they are asked for again once the server
answers.

`packages/ui/src/components/ThemeIcon.tsx:91-97` writes "failed" for an address at any error, and only a change of the
icon set clears it (`:31`). An image can't say why it failed: a file the theme lacks and a lost connection look the
same. Read by the builder of brief 191 and again for this draft, never seen.

## Decisions

All settled. None is open.

- **After an error the page asks the address once more with a plain request, to learn why.** A 404 stands until the
  set changes, which `corpus/wiki/decisions-linux-apps-icons.md` settled. Anything else, or no answer at all, is a
  lost connection.
- **A lost one is asked for again after 5 s, then at doubled steps up to a minute,** the steps the settings use for
  their own retries (`apps/core/src/lib/prefs.ts`). One timer serves all lost addresses, so a full folder is one round
  and not hundreds.
- **Only while an icon with that address is on the screen.** Our own drawing stays up meanwhile, as today.
- **The component's props don't change,** because the apps of imbatranim-apps use it too.

## Files you OWN

- `packages/ui/src/components/ThemeIcon.tsx` and a new test file beside it

## Files you must NOT touch

- `apps/core/src/modules/linux-windows/themeIcon.tsx`, `apps/add-ons/file-manager/`, `apps/backend/`

## What to do

1. Show it first: an image that fails while the request rejects, then a server that answers. Today our drawing stays.
   If the test can't be made to fail, stop and write why.
2. Add the question and the timer. Tests: a 404 asked for once and no more, two icons with one address, an icon that
   leaves the screen while it waits, a change of set that clears the wait.

## Acceptance

- `apps/core/src/modules/linux-windows/themeIcon.test.tsx`,
  `apps/core/src/shared/components/desktop/entryGlyph.test.tsx` and
  `apps/add-ons/file-manager/src/components/EntryIcon.test.tsx` pass, and nothing they expect is changed.
- In a real browser: choose Fluent, stop the backend while the desktop loads, start it again. Within a minute every
  icon is Fluent's, with no reload.
- `npm run check` exits 0.
