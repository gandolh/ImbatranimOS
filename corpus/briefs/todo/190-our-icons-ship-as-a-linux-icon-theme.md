# Brief 190: Our icons ship as a Linux icon theme

**Depends on:** none.

**Builder:** Sonnet: a generator from drawings that exist, and one check.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22, after the owner answered its open questions the same day. Calls marked (planner) are Claude's. Line
numbers are from that day.

## Context

The 17 app icons live in the kit as React components, so no Linux app can use them. This brief also writes them as
Linux icon themes, about 25 KB in the image.

The drawings are data in `design/icon-pack/tools/pack.mjs`, with the colours of the four looks. Section 3 of [the
research](../../wiki/research-linux-icon-themes.md) has the folder layout, tried with GTK 3, and section 2 has every
name and alias.

## Decisions

All settled. None is open.

- **Four themes, the colours baked in** (planner, the research's recommendation): `ImbatranimOS-Apricot-Light`,
  `ImbatranimOS-Apricot-Dark`, `ImbatranimOS-Classic`, and `ImbatranimOS-Classic-Dark`, whose `scalable` folder links
  to Classic's.
- **They are generated when the image is built**, into `/usr/local/share/icons`, which `XDG_DATA_DIRS` already covers
  (`infrastructure/Dockerfile:119`). No generated file is committed.
- **`.dockerignore` lets one file through.** It leaves out `design`, so it gets an exception for
  `design/icon-pack/tools/pack.mjs` and nothing else.
- **The desktop keeps drawing the kit's components.** They change colour with the look, and a file can't.
- **Paint, Diff and Code Editor keep names of our own** (`imbatranim-paint` and so on), so no other theme answers for
  them.

## Files you OWN

- A generator in `scripts/` and its test
- `infrastructure/Dockerfile`, `.dockerignore`
- A test in `packages/ui/src/appIcons/` that compares the two sets of drawings
- `corpus/wiki/decisions-themes.md`, `corpus/todos/`

## Files you must NOT touch

- `design/icon-pack/tools/pack.mjs` and the icon components. If the comparison finds a difference, write it in the
  outcome note and file a todo.

## What to do

1. Write the generator: an `index.theme` for each look, one SVG for each app, and a relative link for each alias. The
   tile's corner becomes `rx`.
2. Run it in the image build, and in the dev stage too.
3. Compare each component's shapes with the drawing in `pack.mjs`. They were copied by hand once.

## Acceptance

- In the dev container, `gtk-update-icon-cache --validate` accepts each theme, and a GTK 3 lookup finds all 17 names
  and every alias in all four.
- The image grows by less than 100 KB. Give both sizes.
- Change one shape in a component, and the comparison fails.
- `npm run check` exits 0.
