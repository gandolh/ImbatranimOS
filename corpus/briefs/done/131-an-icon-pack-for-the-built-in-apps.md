# Brief 131: The built-in apps get an icon pack in the theme's colours, each app its own colour and shape

**Depends on:** nothing. **Runs after:** brief 128, since all of them change the desktop icon.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: the first look of a set of icons, with owner runs and an approval stop.
**2026-12-11, the owner:** the controller runs the tool steps below (the sprite-gen runs use the owner's own login
whoever starts them), so the brief no longer waits on the owner; the owner only approves the look at the stop. Owner
minutes are not recorded.

Filed 2026-12-02. The worked example for owner-run art tools is presentation-sites' brief 24 (subcort's step pictures)
and that repo's `corpus/wiki/research-art-tools.md`. game-engine's brief 13 found that sprite-gen's `pixel-draw` beat an
agent at a 16 px icon.

## Context

The owner, 2026-12-02: "Also can we use sprite-gen to design better icons? The svgs looks good, but they feel they look
like the same by having the same colors and it is kind of hard to distinguish. Of course, the produced sprites needs to
be in the theme and it should still look like an icon-pack for the default apps."

What the code does today:

- **Every built-in app's icon is a lucide line glyph.** Each add-on's manifest names one in `icon:`, and Settings' is in
  [manifest.ts](../../../apps/core/src/manifest.ts):

  | App | Glyph | App | Glyph |
  |---|---|---|---|
  | Browser | Globe | Calculator | Calculator |
  | Calendar | Calendar | Clock | Clock |
  | Code Editor | Code2 | Diff | FileDiff |
  | File Manager | FolderOpen | Image Viewer | Image |
  | Logs | ScrollText | Media Player | PlayCircle |
  | Notepad | FileText | Paint | Palette |
  | Terminal | SquareTerminal | Snipping Tool | Scissors |
  | Sticky Notes | StickyNote | System Monitor | Activity |
  | Settings | Settings | | |

  Notepad's FileText is also the glyph the catalog's Docs uses.
- **They are all one colour, the theme's primary.** [DesktopIcon.tsx](../../../apps/core/src/shared/components/desktop/DesktopIcon.tsx)
  draws the glyph at 20 px in `text-primary` on a raised 40 px tile, with `text-on-surface` in Classic.
- **One icon is drawn at seven sizes:**
  - 12 and 13 px in Settings' lists;
  - 14 px in a window's title bar (Apricot);
  - 15 px in Appearance and the marketplace;
  - 16 px in Start's rows and on the taskbar's task buttons (20 on a phone);
  - 20 px on the desktop tile;
  - 22 px on Start's 52 px pin tiles.

  The taskbar and the title bar tint it too, `text-primary` when focused.
- **The theme's colours** are the tokens in [index.css](../../../apps/core/src/index.css), one block per theme and mode.
  Apricot's five accents (Apricot, Rose, Butter, Sage, Sky), each a pastel with a deep shade, and Classic's four
  (Crimson, Cobalt, Emerald, Signal Orange) are in
  [appearanceStore.ts](../../../apps/core/src/shared/store/appearanceStore.ts). The owner picks one accent, which
  colours the primary.
- **Two kinds of app are out of scope.** Linux apps show their own icons from their desktop entries. The catalog's apps
  (Docs, Sheets, Slides and the rest) name a lucide icon in their descriptors in imbatranim-apps.
- **An approved ruling stands in the way.** The controller's ruling 2 on the 2026-11-13 redesign said "the built OS keeps
  the icons it shows today" (`design/estate-redesign/critiques/imbatranimOS-controller.md`). The owner's ask of
  2026-12-02 overrides it.

## Decisions

All settled. None of them is open.

- **Pixel art doesn't fit, so sprite-gen designs and SVG ships.** A pixel grid is crisp only at whole multiples of its
  size, and these icons are drawn at 12, 13, 14, 15, 16, 20 and 22 px, on screens at DPR 1 to 2.625. A 32 px sprite at
  20 px is a smear. Apricot is rounded and soft, and Classic is flat lines; pixel steps belong to neither. So:
  - sprite-gen's `pixel-draw` runs as the design study: each app's object, silhouette and colours;
  - the builder redraws every chosen design as an SVG on a 24-unit grid.

  The owner chose this on 2026-12-02 over shipping the pixel icons at whole multiples only.
- **It reads as one icon pack:**
  - the same 24-unit grid and 2-unit margin;
  - one object per app, seen from the front;
  - two or three flat tones per part, light from the top left;
  - soft rounded corners and no outline;
  - no text or letters, no gradients;
  - each icon must still read at 12 px.
- **Each app gets its own colour and shape.** The hues come from Apricot's five accents plus ink and paper. No two
  apps share both a hue and a silhouette. The first assignment is in the commands below. The builder may swap a hue when
  the full sheet shows two neighbours too alike, and the outcome lists any swap.
- **The colours are theme tokens, so the pack follows the theme.** The SVGs fill with `var(--k-icon-…)`, defined in
  each theme-and-mode block of `index.css`:
  - Apricot light takes the five pastels with their deep shades, paper (`surface-bright`) and ink (`on-surface`);
  - Apricot dark tunes them to read on a dark tile;
  - Classic draws the same shapes in its four fills plus greys.

  Controller's call (owner may overrule): Classic gets colour too. Alternative: Classic keeps one ink.

  The icons don't follow the accent the owner picks, so they stay apart whichever accent is on.
- **Each icon sits on a tile of its app's pastel.** Owner's answer, 2026-12-02 (asked by the controller): the tile
  takes the app's colour, as on a phone's home screen, and the drawing on it uses the deeper shades of the same hue
  plus ink and paper. The tile is part of the icon (a rounded square on the 24-unit grid), so the colour shows at every
  size, in the taskbar and title bar too. On the desktop and Start, the pastel tile replaces today's raised white tile
  and keeps its corner radius, raise and shadow from 2026-11-13. Only the fill changes. Apricot dark uses a muted dark
  tint of each hue for the tile, and Classic uses the hue's Classic fill. The taskbar, title bar and tiles stop tinting
  the glyph. A focused task and a selected icon keep their accent container, edge or underline, drawn outside the
  pastel tile.
- **The pack lives in the kit,** `packages/ui/src/appIcons/`, with one component per app. Each takes `AppConfig.icon`'s
  props (`size`, `className`) and ignores `strokeWidth`. The add-ons and core import them, and each manifest's `icon:`
  points at its own. The exports are additive, so `SHARED_KIT_VERSION` stays 1. Each icon is 1.5 KB or less.
- **The art folder is `design/icon-pack/`,** already outside Prettier and the deploy mirror. It holds the run folders,
  the sheets and a README with the versions (sprite-gen 4.3.0), the commands, which candidate each icon came from and
  every change made in the redraw. sprite-gen's `report.json` writes the checkout path into `out_dir`, so that becomes
  relative, as game-engine did.
- **The records follow the change:**
  - a dated revisit in [decisions-themes.md](../../wiki/decisions-themes.md) (each app has its own colours, and the 2026-11-13
    ruling 2 is overridden);
  - a line under ruling 2 in the critique file that points to this brief;
  - a pointer in [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md).

## Owner steps first

The runs cost the owner's subscription. Note how long they take; the outcome records it. From the repo root, with
sprite-gen 4.3.0's virtualenv active (it lives in your tools folder, `sprite-gen/.venv`). Looking at the drawings is
fine.

**Batch 1: four icons, for the look approval.**

```bash
mkdir -p design/icon-pack && cd design/icon-pack
P='#f2a97e,#a04b23,#eea6b5,#b23656,#f3d27a,#7f5f1b,#a9c9a4,#4e6c48,#a7c7e7,#376891,#fffdf9,#f4e6d7,#9a7a64,#33241b'
S="a flat desktop app icon from one icon pack: one bold, simple object seen from the front, two or three flat tones per part, light from the top left, soft rounded corners, no outline, no text or letters, no gradient, centred with a 2 px margin; it must read at 16 px"
run() { sprite-gen pixel-draw --out-dir "pixel-draw/$1" --kind icon --size 32 --palette "$P" --style "$S" --candidates 2 --subject "$2"; }
run file-manager "File Manager: an open apricot folder with a cream sheet of paper peeking out of it"
run terminal "Terminal: a dark ink rounded screen with a short apricot prompt chevron and a cream cursor bar"
run notepad "Notepad: a cream notepad page with a sky spiral binding along the top and three short ink lines"
run logs "Logs: a sky-blue scroll, unrolled, with rows of short ink dashes like log lines"
```

**Batch 2: the other thirteen, after the look is approved.** A new shell needs the same set-up lines first.

```bash
cd design/icon-pack
P='#f2a97e,#a04b23,#eea6b5,#b23656,#f3d27a,#7f5f1b,#a9c9a4,#4e6c48,#a7c7e7,#376891,#fffdf9,#f4e6d7,#9a7a64,#33241b'
S="a flat desktop app icon from one icon pack: one bold, simple object seen from the front, two or three flat tones per part, light from the top left, soft rounded corners, no outline, no text or letters, no gradient, centred with a 2 px margin; it must read at 16 px"
run() { sprite-gen pixel-draw --out-dir "pixel-draw/$1" --kind icon --size 32 --palette "$P" --style "$S" --candidates 2 --subject "$2"; }
run browser "Browser: a sky-blue globe with sage continents"
run calculator "Calculator: a sage calculator with a cream display and a grid of round keys, one key apricot"
run calendar "Calendar: a cream calendar page with a rose header band, two binder rings and a grid of dots"
run clock "Clock: a round butter clock face with an ink rim and two hands at ten past ten"
run code-editor "Code Editor: a pair of sky-blue angle brackets around a rose slash"
run diff "Diff: two overlapping sheets, the front one with a sage plus, the back one with a rose minus"
run image-viewer "Image Viewer: a framed picture of sage hills under a butter sun, in a sky frame"
run media-player "Media Player: a round rose button with a cream play triangle"
run paint "Paint: an apricot painter's palette with four colour dots and a thumb hole"
run snipping-tool "Snipping Tool: open rose scissors over a dashed selection rectangle"
run sticky-notes "Sticky Notes: two butter sticky notes stacked at an angle, the top one with a folded corner"
run system-monitor "System Monitor: a sage panel with a rising sky line graph"
run settings "Settings: a warm grey gear with a cream centre"
```

## Files you OWN

- `design/icon-pack/` (new): the run folders, the sheets, the README
- `packages/ui/src/appIcons/` (new) and its exports, with tests
- Each add-on's `src/index.ts` (the `icon:` line only); [manifest.ts](../../../apps/core/src/manifest.ts) (Settings' icon)
- [index.css](../../../apps/core/src/index.css) (the `--k-icon-…` tokens), [contrast.test.ts](../../../apps/core/src/contrast.test.ts)
- [DesktopIcon.tsx](../../../apps/core/src/shared/components/desktop/DesktopIcon.tsx),
  [StartMenu.tsx](../../../apps/core/src/shared/components/taskbar/StartMenu.tsx),
  [Taskbar.tsx](../../../apps/core/src/shared/components/taskbar/Taskbar.tsx) and
  [Window.tsx](../../../apps/core/src/shared/components/window/Window.tsx) (the glyph tint only)
- `design/estate-redesign/critiques/imbatranimOS-controller.md` (one line under ruling 2)
- Corpus: [decisions-themes.md](../../wiki/decisions-themes.md), [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md),
  [status.md](../../wiki/status.md), [log.md](../../log.md)

## Files you must NOT touch

- The Linux apps' icons, the marketplace's named icons (`marketplace.tsx`'s `ICONS`), imbatranim-apps, the sprite-gen
  install.

## Steps

1. **Today's sheet.** Draw the 17 glyphs at every size above, in all four looks. This is the "before".
2. **Batch 1.** Take sprite-gen's pick for each of the four apps. Redraw each as an SVG component in the tokens, with
   the tokens for all four looks.
3. **The study sheet.** It shows:
   - the pixel originals at 1x and 4x;
   - the four SVGs at 12, 14, 16, 20 (on the desktop tile) and 22 px (on Start's tile), in all four looks;
   - today's glyphs beside them.

   Add desktop shots with the four in place, at 1280x800 Apricot light and 390x844 Apricot dark. **Stop and report.**
   The owner approves the look before batch 2 runs. Adjust until it is approved.
4. **Batch 2.** The other thirteen the same way. Then the full sheet of all 17 together, checked for two neighbours too
   alike.
5. **Wire the pack in.** Point every manifest at its icon, swap the white desktop and Start tiles for the icon's own
   pastel tile and remove the tint. Extend the contrast test: each icon's main shape is at 3:1 or more against its
   pastel tile, and each tile is at 1.5:1 or more against the desktop ground behind it, in all four looks.
6. **Record.** Write the README, the decisions revisit, the critique line, the wiki pointer and the outcome. The
   outcome includes the owner's minutes, the bytes the pack adds to the kit's chunk and any hue swaps.
7. **After shots.** The desktop, Start and the taskbar, at 1280x800 Apricot light and 390x844 Apricot dark, plus one
   Classic dark desktop.

## Acceptance

- [x] The owner approved the first four icons' look before batch 2. (They turned batch 1 down, and approved all 17
      redrawn to DESIGN.md instead; see the outcome.)
- [x] All 17 built-in apps draw their pack icon everywhere an app icon is drawn, and no built-in manifest names a lucide
      glyph.
- [x] No two apps share both a hue and a silhouette, as checked on the full sheet; each icon reads at 12 px.
- [x] The icons recolour with the theme and mode, not with the accent; the contrast test covers them in all four looks.
- [x] `design/icon-pack/` holds the run folders with no absolute path, the sheets and the README.
- [x] `npm run check` exits 0; `bash corpus/lint.sh` passes; `SHARED_KIT_VERSION` stays 1, and the outcome names the
      kit commit imbatranim-apps should sync to.

## Owner steps

- The two batches above: batch 1 before the build, batch 2 after the look approval.
- Approve the look of the first four (step 3).
- `node cli.ts imbatranim-os server` from vps-deploy; `kit:sync` in imbatranim-apps when convenient.

## Owner decisions

- Asked 2026-12-02 (owner): "can we use sprite-gen to design better icons? ... the produced sprites needs to be in the
  theme and it should still look like an icon-pack for the default apps." The controller's calls listed for the owner:
  - sprite-gen for the design study, with SVG shipped;
  - Classic gets colour too.
- Asked 2026-12-02 (owner, through the controller): sprite-gen as the design study and SVG shipped ("Study, then
  SVG"), and each icon on a pastel-filled tile rather than a coloured drawing on the white tile ("Pastel-filled
  tile").

## Progress (2026-12-04)

Step 1 is done: today's sheet is `design/icon-pack/sheets/today-<look>.png` in the four looks, and the folder's README
says how it was drawn. Step 2 waits on the owner's batch 1 run (the commands above); sprite-gen isn't in the cloud
session that did step 1, and the runs are the owner's to make. The board was not reachable from that session, so the
ticket was not moved.

## Progress (2026-12-17)

Steps 2 and 3 are done, and the brief stops at the look. Batch 1 ran on the owner's login from this machine in
2 min 38 s (44, 38, 38 and 38 s). The four are in the kit (`packages/ui/src/appIcons/`, c0b2c261) with their tokens in
all four looks, and on the desktop (efa8e8c4): their manifests point at them, and the desktop's 40 px tile takes a pack
icon's colour. Terminal and Notepad were then redrawn inside the 2-unit margin, and Notepad moved to a sage tile
(d1b27bb8). Start's tiles, the tint removal and the contrast thresholds are still step 5's. The study sheet and the two
desktop shots are in `design/icon-pack/sheets/` (`study-batch-1*.png`, `desktop-batch-1-*.png`), and the README lists
the redraw changes and the measured contrast.

For the owner at the look stop:

- the look of the four;
- Notepad as a paper page on a sage tile, as built, or the page as the tile itself in paper (the sheet's last row in
  each look). The prompt's cream page and sky binding leave paper or sky: paper is under 1.5:1 on every light ground,
  and sky read too close to Logs in Apricot dark and Classic. Calendar's cream page in batch 2 meets the same choice;
- Notepad's page on the sage tile is 1.79:1 in Apricot light, under the 3:1 for a main shape; its ink lines (14.67)
  and rings (3.25 on the tile) carry it there;
- the brief's light pastels reach 1.5:1 against the default wallpaper only near its top: which ground the step 5 test
  measures, or deeper light tiles;
- Terminal's dark tile in Apricot dark sits close to today's dark glyph tiles, so it stands out the least of the four;
- Classic keeps the pack's rounded tiles at 12 to 16 px, or squares them.

## Progress (2026-12-20)

The owner, shown batch 1's four in a gallery: "I feel like the presented ones are too different from each other and
they leak personality. … From the ones above i like the terminal one because it looks very intuitively. I do like the
idea from filemanager and notes, but they lack contrast with background in some places." The owner asked for research
in Unix communities and designers' writing, a DESIGN.md for the icons, and the icons drawn to it.

- The research is [research-app-icons.md](../../wiki/research-app-icons.md).
- The rules are [design/icon-pack/DESIGN.md](../../../design/icon-pack/DESIGN.md). Every icon is three layers:
  - a tile in the app's hue, at one tone per look;
  - one figure, in paper or as a dark screen;
  - marks in one colour on the figure.

  The floors are 3:1 for the tile on every surface, 3:1 for the figure on the tile and 4.5:1 for the marks on the
  figure.
- All 17 are drawn to it in `design/icon-pack/tools/pack.mjs`. `audit.mjs` measures the floors against `index.css`'s
  token blocks, and every pair passes in all four looks. `sheet.mjs` draws the sheets: `pack-v2-<look>.png`,
  `pack-v2-pixels-dpr1.png`, and `compare-batch-1-v2.png` for batch 1 beside the redraw.
- Nothing in the kit or on the desktop changed: batch 1's four stay wired as they were until the look is approved. No
  sprite-gen run was made; brief-board isn't installed in this session, so the ticket wasn't moved.

For the owner at the look stop:

- the look of all 17;
- each tile moves from the app's pastel (the owner's answer of 2026-12-02) to a mid tone of the same hue, because a
  pastel tile can't reach 3:1 on a light surface;
- batch 2's sprite-gen runs are no longer needed if the sheet is approved, since the other 13 are already drawn;
- butter reads as ochre at this tone;
- Classic's tiles are square, like its other tiles.

On approval, step 5's contrast test takes the DESIGN.md's floors in place of 1.5:1 for the tile on the ground.

## Outcome (2026-12-20)

Done in `ae1c31a` (1.666.0), ready for deploy. The art and its rules are in `36f23cb` (1.664.0). imbatranim-apps
syncs the kit to `ae1c31a`. Built in a cloud session where `brief-board` isn't installed, so the board wasn't updated.
Owner minutes are not recorded (2026-12-11).

- **The owner's approval**, 2026-12-20, shown the 17 drawn to [DESIGN.md](../../../design/icon-pack/DESIGN.md) on
  their sheets: "Approve the icon look". That takes the mid-tone tiles over the pastel answer of 2026-12-02, and
  Classic's square tiles. Batch 2's sprite-gen runs were not made: the other thirteen were already drawn to the rules.
- **The kit** has a component for each of the 17 in `packages/ui/src/appIcons/`, ported from
  `design/icon-pack/tools/pack.mjs`, each with its tile as a `tile` property. The svg rounds its own corner with
  `border-radius: var(--k-icon-corner, 25%)` (0 in Classic), since an `rx` can't follow the theme. The exports are
  additive, so `SHARED_KIT_VERSION` stays 1. Each source file is 1.41 KB or less. Minified with React external, the
  module grew from 2,992 B (batch 1's four) to 11,118 B: the pack adds 8.1 KB to the kit's chunk, 1.0 KB gzipped.
- **The manifests:** all 17 name their pack icon (Terminal is the REPL add-on's, Diff is the Code Editor's second
  manifest, Settings is core's), and none names a lucide glyph.
- **The tokens:** each of the four blocks in `index.css` holds `--k-icon-corner`, `--k-icon-paper`, `--k-icon-screen`
  and a tile, `-deep` and `-pastel` for apricot, rose, butter, sage, sky and graphite. Batch 1's `-on`, `-mid` and
  ink tokens are gone.
- **The host:** the desktop and Start draw a pack icon as the tile itself, at 40 px on the desktop, 28 px in Start's
  rows and 52 px (48 on a phone) in its pins, keeping the raised shadow in Apricot and the outline in Classic. A
  selected desktop icon takes an accent outline outside the tile. A glyph (a folder, a file, a catalog app) keeps the
  white tile. The taskbar and the title bar needed no change: the pack paints its own fills, so their tint doesn't
  reach it. Classic's title bar shows its focus square in place of an icon, as before.
- **The contrast test** (`contrast.test.ts`) finds the pack's icons in the kit and holds DESIGN.md's floors in all
  four looks, in place of step 5's 1.5:1 on the ground. The tile is at 3:1 on every surface, paper and screen at 3:1 on
  the tile, a deep mark on paper and a pastel mark on a screen at 4.5:1, and paper on a screen at 4.5:1. A pastel rose
  tile put in as a check failed it. The wallpaper is reported in DESIGN.md, not tested, for the reasons given there.
- **Hue swaps** from the first assignment in the commands above, made so that each hue has about three apps and a
  hue's apps have different silhouettes: Calculator sage to butter, Code Editor sky to sage, Diff sage and rose to sky,
  Image Viewer to rose, Snipping Tool rose to apricot, and Notepad sky to sage (batch 1). Terminal's ink and Settings'
  warm grey became graphite. In Classic, rose and apricot were 16° apart and were moved apart; every neighbouring pair is now 28° or more.
- **The after shots** are in `design/icon-pack/sheets/after-*.png`: the desktop at 1280x800 Apricot light and Classic
  dark and 390x844 Apricot dark, and Start at 1280x800 Apricot light and 390x844 Apricot dark. Each shows the taskbar.
  They are the dev desktop with made-up launchers, drawn with the API mocked.
- **The records:** the README, a revisit in [decisions-themes.md](../../wiki/decisions-themes.md), a line under ruling
  2 in the critique file, a pointer in [ui-desktop-layer.md](../../wiki/ui-desktop-layer.md), and a line in
  [status.md](../../wiki/status.md). [Brief 178](../todo/178-research-the-icon-pack-as-a-freedesktop-icon-theme.md)
  researches the pack as a freedesktop icon theme.

Tests: the kit's `appIcons.test.tsx` has the 17 and a new one: an icon draws nothing else in its tile's colour. The
corner test reads the svg's style. `DesktopIcon.test.tsx` checks the pack icon at 40 px with the outline only when
selected. `contrast.test.ts` has three new tests per look.

**Checks run:** each test file while working, `node design/icon-pack/tools/audit.mjs` (exit 0), and `npm run check`
once after the last change (exit 0, 3695 tests). The dev desktop in Chromium in all four looks, with each look
showing 17 pack tiles on the desktop. `bash corpus/lint.sh` (exit 0).

**Checks skipped:** Safari on an iPhone, for the svg's rounded corner. The owner's check.

**Owner steps:**

- from the vps-deploy checkout, `node cli.ts imbatranim-os server`;
- `kit:sync` in imbatranim-apps to `ae1c31a`, when convenient;
- the svg's rounded corner on an iPhone.
