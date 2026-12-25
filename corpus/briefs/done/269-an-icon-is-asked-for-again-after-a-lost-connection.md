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

## Outcome (2026-12-26)

Built as written, 1.799.0, in `ThemeIcon.tsx` and a new test file beside it. The component's props are the same. A deploy
brings it to the server.

- **How it works.** An address whose image failed goes on a list at once and a plain request asks why. A 404 takes it off the
  list. When the timer fires, the list is emptied and every icon on the screen asks for its address like a new one; an address
  that no icon shows is left alone, and the next icon that shows it asks at once. An image that loads starts the steps at 5 s
  again. Because an address waits from the moment it failed, a request that never gets an answer holds nothing up.
- **Tests.** Eight, and all eight failed on the old code. The first failed there on what a person sees: no image is asked for
  after 5 s. Each rule was broken once and at least one test failed: a 404 asked again, a late 404 of an earlier set, no
  doubling, no limit of a minute, no new start after an answer, a wait that a change of set leaves running or leaves long, a
  timer for each address, and a 503 taken for a final answer.
- The three test files the Acceptance names pass as they are.
- **In a browser** (headless Chromium, a backend of its own in the dev container): Fluent chosen, the page loaded again, and
  the backend ended while 14 icon requests were on their way. On the old code no icon was Fluent's 62 s after the backend was
  back. On the new one all 32 were within a second of its first answer, 17 s after the loss, with no reload. The page asked for
  14 images, sent 14 plain requests, and asked for 14 images again.
- **What it costs:** one more small request for each icon a theme lacks, once for each choice of a set.

The full `npm run check` runs once for briefs 270, 269, 266 and 271 together; its result is in the outcome of [brief
271](../todo/271-an-open-gtk-4-app-follows-a-new-icon-set.md).
