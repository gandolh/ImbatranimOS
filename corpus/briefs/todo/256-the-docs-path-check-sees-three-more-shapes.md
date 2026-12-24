# Brief 256: The docs site's path check sees three more shapes of a path

**Depends on:** none.

**Builder:** Sonnet: one function with its cases, and a paragraph.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

The docs build fails when a generated page shows a folder of the machine that built it. The check misses three ways
such a path can be written. Nothing leaked so far: a plain search over 648 files found none.

`namesFolder` in `apps/docs/scripts/check-reference-paths.mjs:13-20` answers no for a file address
(`file:///srv/site/src/x.ts`), for a path that ends a sentence (`built in /srv/site.`) and for a path after an escaped
line break inside a string, the way a search index holds it. The docs-site skill of the my-personal-skills repository
has a copy that sees all three. Shown by a small script that ran both functions over the 17 cases our test has and
these three: ours is wrong on the three, the skill's is right on all 20.

`apps/docs/README.md` has a section "Keeping the reference from rotting" that names the coverage gate and not this
check.

## Decisions

All settled. None is open.

- **Take the skill's function, its four patterns and its cases, not its whole file.** The skill's file passes when the
  reference folder is missing. Ours fails there, and that is the safer answer for a site we publish.
- **It keeps our name, `namesFolder`,** so the check and the test read as before.
- **The guide's paragraph says what a hit means:** Compodoc was started outside the backend's folder, and how to start
  it.

## Files you OWN

- `apps/docs/scripts/check-reference-paths.mjs`, `apps/docs/scripts/check-reference-paths.test.mjs`
- `apps/docs/README.md`

## Files you must NOT touch

- `apps/docs/scripts/sync-corpus.mjs`, `apps/docs/package.json`

## What to do

1. Add the three shapes to the test and see them fail, then the function.
2. Add the skill's other cases that ours doesn't have.
3. Write the paragraph.

## Acceptance

- The cases the test file has today pass unchanged.
- The docs site builds, and the check passes over the real reference.
- With a page of the built reference changed by hand to hold a file address of the checkout, the check fails and names
  the page. The change isn't committed.
- `npm run check` exits 0.
