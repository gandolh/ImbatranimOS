# Brief 245: Compare with HEAD shows the committed file as it is

**Depends on:** none.

**Builder:** Sonnet: one git call read as bytes, with a test that runs the real library.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Compare with HEAD in Git GUI shows a difference in the last line of almost every file, also when nothing changed
there. And an old Romanian text file has replacement signs on its left side, while the right side reads it well since
brief 229.

`showAtHead` runs `git show` through `exec` (`apps/backend/src/modules/git/git.service.ts:628-649`, `:153-181`).
`exec` uses the `execa` library as it comes, and that takes the last line break off the output and decodes it as
UTF-8. Shown by a small script with the repo's own `execa` and an invented repository: a committed `one\ntwo\n` comes
back as `one\ntwo`.

The tests don't see it. `apps/backend/src/modules/git/git.brief76.real.spec.ts:5-45` puts a stand-in in the place of
`execa`, which keeps the line break, so `content: "committed\n"` (`:280`) passes.

## Decisions

All settled. None is open.

- **`showAtHead` reads the output as bytes, with the last line break kept.** Every other git call keeps `exec` as it
  is, because their parsers were written for its output.
- **The bytes become text in the backend:** UTF-8, else windows-1250 when there is no NUL byte, else as today. That is
  brief 229's rule. The backend can't load the kit, which is made for the browser, so it gets a small file of its own
  that uses Node's decoder for windows-1250.
- **The answer keeps its shape** (`content`, `exists`), so Git GUI and Diff need no change.
- **The limits of `exec` hold here too:** its time, its size and its sentences.
- **Stored data stays as it is:** the call only reads.

## Files you OWN

- `apps/backend/src/modules/git/git.service.ts` (`showAtHead`, and what it shares with `exec`)
- A new small file for the decoding in `apps/backend/src/modules/git/`, with its spec
- A new spec for `showAtHead` with the real `execa`: every spec of the git folder that names it has a stand-in for it

## Files you must NOT touch

- `packages/ui/`, `apps/add-ons/code-editor/`, the other git calls

## What to do

1. A failing spec without the stand-in: a file that ends with a line break, one that doesn't, one that ends with
   `\r\n`, an empty one, and one in windows-1250. If Jest can't load `execa`, which is an ES module, run a small Node
   process from the spec and say so in the outcome.
2. The change. Check that Node in the image knows windows-1250: 256 bytes give 256 different characters.
3. Run the other specs of the git folder: they pass unchanged.

## Acceptance

- For each file in step 1 the text is what `git show HEAD:<file>` writes, byte for byte after it is encoded back.
- In the running desktop with Git GUI from the catalog: a file with one changed line in the middle shows one
  difference in Compare with HEAD. Before the change it showed two. Both captures are looked at.
- A committed windows-1250 file shows the same letters on both sides.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
