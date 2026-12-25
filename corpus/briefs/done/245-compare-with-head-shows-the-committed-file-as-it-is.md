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

## Outcome (2026-12-25)

Built as written, 1.772.0. Compare with HEAD has the committed file byte for byte: a file with one changed line shows one
difference, and an old Romanian file has its letters on both sides. Ready for deploy (`server`).

- **Where things are.** `git.service.ts`: `run` is the one place that starts git, with the limits and the sentences.
  `exec` takes text from it as before, and `execBytes` takes the bytes, the last line break included. `showAtHead` uses
  the second. `text-encoding.ts` turns the bytes into text.
- **A byte order mark arrives as before.** The text keeps it, so it still is every byte of the file.
- **Jest can't load `execa`, but no second process was needed.** `git.old-text.real.spec.ts` lets Node load the real
  library, outside Jest's modules, through `process.getBuiltinModule("module")`. Its repository is invented and has its
  own `HOME` and `GIT_CONFIG_GLOBAL`. A git that a spec starts itself needs `env: process.env`, because Jest's
  `process.env` is a copy.
- **windows-1250 in the image:** Node 26.15.0 gives 256 different characters for the 256 bytes there, in the dev container
  and in `node:26.15.0-alpine`.
- **Tests first:** 6 of the 11 cases failed on the old code: every file that ends with a line break, and the old one.
  Each rule was then broken once and seen by a test: the last line break taken off, UTF-8 only, a NUL byte not looked
  at, git's error text lost, no size limit. The other specs of the git folder pass unchanged.
- **By hand in the running desktop,** with Git GUI installed from the catalog, on a throwaway home: a file with one
  changed line showed two differences before and shows one. A windows-1250 file with two changed lines showed all twelve
  as different, with replacement signs on the left, and shows two, with the same letters on both sides. Both files in the
  folder kept their checksums.

The size limit now counts bytes for this call. Before it counted characters, so a text over 10 MB with many Romanian
letters could pass.

The full `npm run check` ran once, after the last of briefs 245, 244, 250 and 251.
