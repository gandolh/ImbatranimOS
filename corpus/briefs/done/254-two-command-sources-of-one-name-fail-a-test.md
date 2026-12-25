# Brief 254: Two built-in command sources with one name fail a test

**Depends on:** none.

**Builder:** Sonnet: one test.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

A built-in app can add its own results to Start's search. When two sources carry the same group name, the second is
dropped without a word, and its results never show. After this a test fails and says which app and which name.

The loop at `apps/core/src/manifest.ts:82-88` registers a source only when no other has its group. Brief 232 met it:
the Terminal got a second switch, and its builder had to join both into one source
(`apps/add-ons/repl-interpreter/src/index.ts`) after finding out why it was missing. For an app from the Marketplace
the same case is reported already (`apps/core/src/modules/marketplace/kitHooks.tsx`, "Another source already lists
results under").

## Decisions

All settled. None is open.

- **Refuse, don't join.** A result finds its source by its group (`activateItem` in
  `apps/core/src/shared/commands/CommandSourcesRegistry.ts:43`), so two sources with one name can't be told apart when
  a result is opened.
- **A test and not a message at run time.** Built-in apps change only in a commit, and every commit passes the gate.
  The loop's own check stays: it also keeps a hot reload from registering everything twice.
- **The test asks one thing:** every source that a built-in app declares is in the registry. That also catches a name
  that the shell itself uses, such as "Files".

## Files you OWN

- A new test file beside `apps/core/src/manifest.ts`

## Files you must NOT touch

- `apps/core/src/manifest.ts`, `apps/add-ons/repl-interpreter/`, `apps/core/src/shared/commands/`

## What to do

1. Write the test, with the app's name and the group in its message.
2. Split the Terminal's source in two for a moment and see it fail.

## Acceptance

- With the Terminal's source split in two, the test fails and its output has "Terminal" in it. The split isn't
  committed.
- Both of the Terminal's switches still come up in Start's search in the desktop.
- `npm run check` exits 0.

## Outcome (2026-12-25)

Built as written, 1.782.0: one test, `apps/core/src/manifest.test.ts`. Nothing to deploy.

- **What it asks.** Every command source that a built-in app declares is in the registry, and so are the shell's own three
  (Apps, Files and recent files).
- **The shell's three are in it for a reason the brief didn't have.** The apps' sources register before the shell's, because
  `appsSource.ts` imports the manifest. An app that takes the name "Files" is therefore in the registry, and the shell's
  own Files search is the one that is missing. A test of the apps alone would pass there.
- **Seen to fail twice, neither of them committed.** With the Terminal's source split in two, the output has
  `Terminal has a source with the group "Terminal"`. With the Terminal's source named "Files", it has
  `The shell has a source with the group "Files"`. Above the list stands what to do: give the group another name, or make
  one source of the two.
- **By hand in the running desktop:** Start's search finds "Screen reader support in the Terminal" and "Notify when a long
  command finishes".

The full `npm run check` runs once, after the last of briefs 259, 260, 249, 253, 254, 257 and 258; the last one's outcome
has the result.
