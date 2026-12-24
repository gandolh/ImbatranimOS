# Brief 260: The download sizes of the icon sets are checked when the pin moves

**Depends on:** 259 first: this test lives beside those two.

**Builder:** Sonnet: one comment, one test and one sentence in a guide.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Settings says how much Fluent and WhiteSur download, and the two numbers are typed into the code. They were right for
the release the image is built from today. When that release moves, nothing reminds anyone to look at them again.

`apps/core/src/shared/store/appearanceStore.ts:38-39` holds "4.3 MB" and "4.9 MB", and
`apps/core/src/modules/settings/AppearanceSettings.tsx` prints them before a click. They come from section 5 of
`corpus/wiki/research-linux-icon-themes.md`, measured at the commit that `infrastructure/nix/nixpkgs-pin.env` names
today. The package list the image carries has no sizes. Read in the code.

## Decisions

All settled. None is open.

- **The words stay as they are, and a test ties them to the pin.** The commit they were read at stands beside them in
  a comment, and the test compares it with the pin file. Asking the binary cache for the size while Settings is open
  would add a wait and a request to a row that needs neither.
- **A machine that moved to a newer release by itself, from Updates, may show a number that is a little old.** That is
  accepted: the row gives an idea of the size before a click, and the job's log shows the real download.
- **The test is one of the root's script tests.** It reads a file of the image and one of the desktop, and the cached
  test of a workspace would not notice that the first one changed.

## Files you OWN

- `apps/core/src/shared/store/appearanceStore.ts` (a comment), a new test file in `scripts/`
- `infrastructure/README.md`, "The pin": one sentence

## Files you must NOT touch

- `infrastructure/nix/nixpkgs-pin.env`, `apps/core/src/modules/settings/AppearanceSettings.tsx`

## What to do

1. Write the commit into the comment and the test that reads both files as text.
2. Make the test's message say what to do: read the two download sizes at the new commit, change the numbers if they
   moved, and write the new commit down.
3. Put the command that reads a package's download size from the cache into the guide's sentence.

## Acceptance

- With one character of the pin's commit changed for a moment, the gate fails with that message.
- The command in the guide, run at today's pin, gives 4.3 and 4.9 MB.
- `npm run check` exits 0.
