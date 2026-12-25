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

## Outcome (2026-12-26)

Built as written, 1.797.0. Nothing to deploy by itself: the check runs with the next docs build.

- **`namesFolder`** has the four patterns of the docs-site skill's function: what stands before a path, what carries a name
  on after it, a line break that JSON escapes, and the two slashes of an address. Its name stays, and an empty or missing
  reference still fails.
- **Tests first:** the three shapes, in six cases, failed on the old function. The skill's other cases came with them, 19 new
  ones in all, and the 22 tests the file had pass unchanged. Then each pattern was broken once, and each time a test failed.
- **`apps/docs/README.md`** names the check, what a hit means and where Compodoc has to start.
- **The docs site was built from nothing** in a folder of its own in the dev container, with `.docusaurus/`, its cache and
  the reference deleted first: exit 0, 442 files in the reference, and the check passes over them. A file address of the
  checkout, put by hand on the guard's page, stopped the check, which named `guards/SessionGuard.html`; with the page put back
  it passed. That page holds two addresses, of the SVG namespace and of TypeScript's handbook, and none of ours (brief 255).

**The full `npm run check`** ran in the dev container with the code of briefs 263, 261, 262, 255 and 256: exit 0,
with the 11 script tests. Turbo replayed most of the other results from the runs of brief 262, whose code was the same, so the
typecheck and every workspace's tests ran once more with `--force`: exit 0, with 2,473 backend tests, 257 end-to-end tests,
1,220 tests of the desktop, 169 of Files and 41 of the docs site.
