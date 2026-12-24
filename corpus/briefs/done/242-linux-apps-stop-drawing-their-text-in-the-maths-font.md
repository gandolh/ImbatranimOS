# Brief 242: Linux apps stop drawing their text in the maths font

**Depends on:** none.

**Builder:** Sonnet: one generated file, measured with one command, and a walk with two apps.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from brief 192's captures, where every menu and file list of a GTK app is set in a serif font.

## Context

Linux apps read their fonts from the file `FONTCONFIG_FILE` names (`/etc/fonts/nix-apps.conf`), which
`infrastructure/nix/setup-image.sh` writes at image build. It names two font folders, a cache folder and three
aliases: `sans-serif`, `serif` and `monospace`, each to its DejaVu family. The image's base profile holds
`nixpkgs#dejavu_fonts` and nothing else.

Measured in the dev container on 2026-12-24, with the file as it is:

- `fc-match Sans` answers `DejaVu Math TeX Gyre`, a serif face for formulas. So do `system-ui`, `Cantarell`,
  `Adwaita Sans` and `Adwaita Mono`.
- `fc-match Sans:bold` answers `DejaVu Sans Bold`, and `fc-match Monospace` answers `DejaVu Sans Mono`.
- `fc-pattern -c monospace` shows the alias at work (`"DejaVu Sans Mono"(w) "monospace"(s)`), and
  `fc-pattern -c Sans` shows no rule for that name.

The reason: GTK 3 asks for `Sans`, and GTK 4 with libadwaita for `Adwaita Sans` and `Adwaita Mono`. The file knows
none of these names, so no family matches and the weight decides. The maths face is the only one whose weight is
Regular; DejaVu Sans is Book. Bold text has no such rival, which is why window titles and headings are sans today and
everything else is not.

On the command line `fc-match sans-serif` reads the hyphen as a size and asks for `sans`. Write `sans\-serif` there.

The production image has no `fc-match` (looked for on 2026-12-24); the dev image has Alpine's, which reads the same
file. The file's text is the same in both.

## Decisions

All settled. None is open.

- **The file answers the names apps ask for.** To DejaVu Sans: `sans`, `system-ui`, `ui-sans-serif`, `Adwaita Sans`,
  `Cantarell`. To DejaVu Sans Mono: `ui-monospace`, `Adwaita Mono`. To DejaVu Serif: `ui-serif`. The three aliases of
  today stay.
- **A name the file doesn't know ends at DejaVu Sans.** One last rule appends it to every request, so an unknown
  family is drawn in the plain face and never in whichever face happens to have the weight asked for. A name the file
  does know is not changed by it.
- **No new font comes into the image.** DejaVu is the family Linux apps have. Which font their text should be in is a
  question of looks and isn't asked here.
- **Each toolkit's request is measured, not assumed.** If GTK 3, GTK 4 or Qt asks for a name that isn't in the list
  above, it joins the list, with the command that showed it.
- **The file's text has one home that a check can read.** If the check below needs the text outside the image build,
  move it into a file or a small script of its own beside `setup-image.sh`, which then uses it. The image's file is
  byte for byte what that home produces.
- **Nothing is written into a home folder.** The fix is the image's file. A user's own fontconfig file is theirs.

## Files you OWN

- `infrastructure/nix/setup-image.sh`, and a new file beside it if the fonts file's text moves
- A check or test of the rules, where the repo's other image-side checks are
- `corpus/wiki/decisions-linux-apps-input-files-look.md` (it is at 199 of 200 body lines: move a section out before
  you add to it), `infrastructure/README.md` where it names the fonts file

## Files you must NOT touch

- `infrastructure/Dockerfile`, apart from a `COPY` line a new file needs
- `apps/core/`, `apps/wayland-host/`, `packages/ui/`
- `apps/backend/src/modules/linux-apps/toolkit-icons.ts` (brief 192)

## What to do

1. In the dev container, in a folder of your own: write down what `fc-match` answers today for every name in
   Decisions, for an unknown name, and for `Sans:bold`, `Serif` and `Monospace`. Then what a GTK 3 app, a GTK 4 app
   and a Qt app ask for (Mousepad, GNOME Text Editor and FeatherPad are in the Nix store from brief 192).
2. A check that fails on today's text: it asks fontconfig, with the generated file, for those names and compares the
   families. See it fail. It runs where fontconfig and the base profile are, and says so plainly where they are not;
   it must not pass silently there.
3. The rules. Then the check again, and each rule taken out once to see the check name it.
4. One app per toolkit, started with the new file, before and after: the main window and the file dialog. Captures
   stay in your scratch folder; one contact sheet.

## Acceptance

- With the generated file, in the dev container: every name in Decisions answers its DejaVu family, an unknown name
  answers DejaVu Sans, `Sans:bold` answers DejaVu Sans Bold, and `Serif` and `Monospace` answer as before.
- A GTK 3 app's menus and file list, and a GTK 4 app's, are drawn in DejaVu Sans, shown before and after. For Qt:
  what it asks for and what it gets, before and after.
- A monospace text view (the editor's own text) is still monospace.
- The check fails when the rule for `sans` is taken out, and when the last rule is.
- `npm run check` exits 0. Deploy step: `imbatranim-os all`, the owner's. The built image's file holding the new rules
  is the controller's check.

## Outcome (2026-12-24)

Built, 1.742.0. Menus, file lists and buttons of Linux apps are drawn in DejaVu Sans. The fonts file's text moved out of
`setup-image.sh` into `infrastructure/nix/fonts-conf.sh`, which prints it; the image build writes that output as it is.

**What `fc-match` answers**, in the dev container, the old text and the new:

| Asked | Before | After |
|---|---|---|
| `sans-serif` | DejaVu Sans | DejaVu Sans |
| `sans`, `Sans Serif`, `system-ui`, `ui-sans-serif`, `Adwaita Sans`, `Cantarell` | DejaVu Math TeX Gyre | DejaVu Sans |
| `monospace` | DejaVu Sans Mono | DejaVu Sans Mono |
| `ui-monospace`, `Adwaita Mono` | DejaVu Math TeX Gyre | DejaVu Sans Mono |
| `serif` | DejaVu Serif | DejaVu Serif |
| `ui-serif` | DejaVu Math TeX Gyre | DejaVu Serif |
| an unknown name | DejaVu Math TeX Gyre | DejaVu Sans |
| `Sans:bold` | DejaVu Sans Bold | DejaVu Sans Bold |
| `Sans:italic` | DejaVu Serif Italic | DejaVu Sans Oblique |

**What each toolkit asks for** (`FC_DEBUG=5`, one start of each app). The Context has two of them the other way round:
Mousepad (GTK 3) asks for `Adwaita Sans` and `Adwaita Mono`, Text Editor (GTK 4) for `Sans`, `Monospace` and
`Adwaita Mono`. FeatherPad (Qt 6) asks for `Sans Serif` and `Monospace`, so `Sans Serif` joined the list. All three were in
the maths face before, Qt too, and Mousepad's own text with them: it is monospace only since this brief.

**The check** is `infrastructure/check-fonts.sh`, and the command is in `infrastructure/README.md`. It asks `fc-match`
in the dev container. On a machine without it, or without the base profile's fonts, it says that nothing was checked and
fails. On the old text 20 of its 33 answers were wrong. Each of the 12 names' rules taken out once fails by that name,
and without the last rule the unknown name fails. It also fails when a rule would beat a font the person installed under
that name (`binding="same"`). It was a `node:test` file under `scripts/` first, and knip took `fc-match` for a binary
missing from `package.json`; a shell script beside `image.sh` needs no exception there. No task of the gate runs it.

**Tried and left out:** a rule for `emoji`, which GTK and Qt ask for when a text has one. With Noto Color Emoji
installed the three apps drew the same emoji on the old file, the new one, and the new one with that rule.

**Different from the brief:** the three icon sections of the decisions page moved to
[decisions-linux-apps-icons.md](../../wiki/decisions-linux-apps-icons.md), not one, because they are one subject.

**Checks run:** the check above (exit 0, 33 answers), `npm run check` in the dev container, in a folder of our own with a
fresh `npm ci` (exit 0 on the second run, which took the test results from the first; that one failed on the knip line
above alone), `npm run check:fast` on the host (exit 0), `bash corpus/lint.sh` (exit 0). **Checks skipped:**
the image build, the controller's step: the image's `/etc/fonts/nix-apps.conf` should hold the new rules. **Owner
steps:** from the vps-deploy checkout, `node cli.ts imbatranim-os all`; Linux apps that are open take the new fonts at
their next start.

**Checked again after the build (2026-12-24, planner):** `check-fonts.sh` in the dev container gives 33 answers and
none wrong, and the same check on the fonts file's text from before this brief gives 20 wrong. The gate and every
test passed there, none from the cache. The production image built from this commit starts healthy, and its
`/etc/fonts/nix-apps.conf` is byte for byte what `fonts-conf.sh` prints for the image's two folders (12 name rules and
the last rule). The image has no `fc-match`, so what fontconfig answers was asked in the dev container only.
