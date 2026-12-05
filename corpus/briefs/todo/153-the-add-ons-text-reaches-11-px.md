# Brief 153: The add-ons' text reaches 11 px

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: a density change across 35 add-on files, judged on rendered screens.

Filed 2026-12-05 from owner call 8 in [ai-tells.md](../../wiki/ai-tells.md), which the owner approved with its
recommendation as part of [the unslop pass](../done/152-unslop-the-ui-text-and-look.md): leave the add-ons' small text
to a brief that runs them in the dev container.

## Context

The board set an 11 px floor for the shell's text (`text-label`). The add-ons use `text-micro` and `text-tiny` (9 and
10 px) on 72 lines in 35 files. Raising them changes every add-on's density, so each screen has to be looked at.

## Decisions

All settled.

- **The floor is 11 px everywhere:** `text-micro` and `text-tiny` give way to `text-label` in the add-ons, unless a
  rendered screen shows a row that no longer fits; such a row is fixed by its layout, not by keeping the small size.
- **The two tokens stay defined** while any marketplace app may still use them; a later brief can drop them.

## Files you OWN

- The add-on files that use `text-micro` or `text-tiny` (`grep -rn "text-micro\|text-tiny" apps/add-ons`), and their
  tests.
- Corpus: [ai-tells.md](../../wiki/ai-tells.md), [ui-conventions.md](../../wiki/ui-conventions.md),
  [log.md](../../log.md).

## Files you must NOT touch

- `vendor/house-style/`, the shell (`apps/core`), the kit (`packages/ui`), the theme tokens.

## Steps

1. Screenshot every add-on that uses the small sizes in the dev container, in each look, at 1280×800 and on a phone.
2. Move the sizes, then screenshot the same screens and compare.
3. Fix each row that no longer fits by its layout.

## Acceptance

- [ ] No add-on uses `text-micro` or `text-tiny`.
- [ ] Before and after screenshots of each changed add-on show nothing clipped or wrapped badly.
- [ ] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.
