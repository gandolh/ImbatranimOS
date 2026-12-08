# Brief 133: The file dialog fits a phone

**Depends on:** brief 132 (the kit dialog's height and width caps).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one shell dialog, its layout under 600 px and its touch sizes.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S2 (rank 2 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

`FilePicker.tsx` (`apps/core/src/shared/components/files/`, opened through `system/filePortal.tsx`) is a fixed
520x340 box. On a 390 phone it spans x -76 to 466 and on a 360 one -91 to 451: Close, the places (Home, Notes,
Recent) and Save are off the screen, and every row is cut on the left. Notepad, Code Editor, Diff, Image Viewer, Media
Player, Snipping Tool and Paint open and save through it, so none of them can open or save a file on a phone. On a
touch tablet it fits, but the places and Up are 16 px, the name field and Save 25 px and the rows 28 px.

Shots: `shots/phone-390-dark/app-notepad-dialog.png`, `shots/phone-360-dark/app-image-viewer-dialog.png`.

## Decisions

None of them is open.

- **Under 600 px** the dialog fills the screen above the taskbar, as Android's file picker does: its title band with
  Close on top, the places as a row that wraps above the list (a list, not a side pane), the list, then the name field
  and the action button at the foot.
- **From 600 px up** it keeps today's 520x340 look, inside brief 132's caps.
- **Touch sizes:** on a touch-only screen the rows, the places, Up, the name field and the action button are 44 px.
- **Opening:** a tap on a folder opens it and a tap on a file selects it on every screen, as today.

## Files you OWN

- `apps/core/src/shared/components/files/FilePicker.tsx`, `apps/core/src/system/filePortal.tsx` and their tests.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The kit `Dialog` (brief 132), the apps that call the picker.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test that fails today: under 600 px the picker's box is the screen's width and the places sit above the list.
2. Build the phone layout and the touch sizes.
3. Walk Notepad's Open and a Save at 390x844 and 360x640, Image Viewer's Open at 768x1024 and both at 1280x800: open a
   file in a subfolder of Documents and save one into Pictures.

## Acceptance

- [ ] At 390 and 360 nothing in the picker is off the screen, and a file is opened and one saved by touch.
- [ ] Rows, places, Up, the name field and the action button are 44 px on a touch-only screen.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of Notepad's Open and a Save,
      read, in a scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-08, 1.529.0, commit `532f55e5`)

`FilePicker` reads two media queries: under 600 px it takes the dialog's cap (width `100vw - 16 px`, height `100dvh`
less the taskbar twice and the title band), the places wrap above the list with the path on its own line, and the name
field and Save sit at the foot; from 600 px up it keeps 520x340. On a touch-only screen the places, Up, rows, the name
field, Save, Select this folder and the All files label are 44 px. No kit change.

Tests: three in `filePortal.test.tsx` (phone layout and order, window box from 600 px up, 44 px controls); they failed
before the build (no picker marker). At 390x844 and 360x640 nothing is off the screen: a Notepad file in
`Documents/<subfolder>` opened and a new file saved into Pictures by touch, and the same at 768x1024 and 1280x800.
The walk's probe lists no small target but the 13 px checkbox box (its label is 44 px). Shots (run folder
`os-briefs-2026-12-08/133/`): `before/` and `after/` hold `file-save` and `file-open` at 1280x800 and 390x844 in
Apricot light and dark (and 360x640, 768x1024); `flow/` holds Notepad's Open in a subfolder and Save into Pictures at
each size. At 768x1024 the 340 px box shows about four 44 px rows and scrolls; the brief keeps the box.

