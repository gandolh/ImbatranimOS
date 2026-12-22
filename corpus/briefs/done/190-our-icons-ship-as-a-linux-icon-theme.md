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

## Outcome (2026-12-22)

Done in the commit ending in "(brief 190)", 1.680.0. Ready for deploy.

- **The generator** is `scripts/icon-themes.mjs`, `node scripts/icon-themes.mjs <folder>`. It writes 17 drawings and 14
  alias links for each look, and `ImbatranimOS-Classic-Dark/scalable` as a link to Classic's.
- **In the image** a small stage of its own, `icon-themes`, runs it from two files, the generator and `pack.mjs`. The
  `prod` and `dev` stages copy the result into `/usr/local/share/icons`. The `dev` stage also gets `pack.mjs`, for the
  kit's test.
- **`.dockerignore`** lets the one file through, a folder at a time. Checked with `@balena/dockerignore`, a port of
  Docker's matcher, run over the 149 files under `design/`: only `design/icon-pack/tools/pack.mjs` gets in.
- **The comparison** is `packages/ui/src/appIcons/packDrawings.test.tsx`: the 17 apps draw the same shapes, with no
  difference. A radius changed in `ClockIcon.tsx` failed it for Clock. The pack's colours also match core's four token
  blocks (checked once, no test holds it).
- **Outside the brief's list:** `packages/ui/turbo.json` adds `pack.mjs` to the test's inputs, so a change to the
  drawings can't replay a cached green.
- **The generator's test** is run by hand, `node --test scripts/icon-themes.test.mjs`, like the other script tests: the
  gate doesn't run them.

**In the dev container:** `gtk-update-icon-cache -f` then `--validate` on a copy of each theme exit 0; the tool was
unpacked from its Alpine package into `/tmp`, not installed. GTK 3.24.52 finds all 31 names (17 and 14 aliases) in all
four themes. The themes are 25,485 bytes of files, 264 KB as 4 KB disk blocks with their folders.

**Checks run:** `npm run check` in the dev container (exit 0 on the second run; the kit has 282 tests, 18 of them new. The first run hit the 5 s limit
in one `ContextMenu` test on a busy laptop, which passed alone), `node --test scripts/icon-themes.test.mjs` (4 of 4),
`bash corpus/lint.sh` (exit 0).

**In the built image** (the controller's build): 337,603,487 bytes before and 337,653,166 after, so 50 KB more, and the
layer with the themes is 25.5 KB. All 31 names are found in all four themes there, and the container starts healthy.

**Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os server`.
