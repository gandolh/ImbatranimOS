# Brief 167: The apps on a phone: the Code Editor hands text files to Notepad, Calendar opens on Agenda, folder icons reach 3:1, System Log's two faults

**Depends on:** brief 162 (`useTouchOnly()` in the kit), brief 156 (a selected folder keeps its icon), brief 163 (System Log's touch rows).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: four small, independent changes in four add-ons, each with its own test.

Filed 2026-12-11 from the owner's answers to calls 5 and 6 of
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), the last item of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md), and two
faults the builder of [brief 163](163-five-hand-rolled-controls-take-the-touch-floor.md) noticed in System Log.

## Context

1. **Code Editor.** Every file it opens goes through `openTargets` (`CodeEditor.tsx:183`): the open intent and the file
   dialog arrive as `source` (`:64`, `useOpenIntent`, effect at `:261-267`), a Problems hit through `openPath` (`:253`).
   A session's tabs are restored with `quiet: true`. Notepad opens a file from the same intent payload,
   `{ openPath, root }` (`Notepad.tsx:61-66`), has no extension filter in `openDoc` (`:25-58`), and is `multiInstance`
   (`apps/add-ons/notepad/src/index.ts:15`). For a file over 1 MiB (`MAX_OPEN_BYTES`, `notepadRoot.ts:13`) Notepad
   hands it to the Code Editor and closes itself (`Notepad.tsx:35-43`).
2. **Calendar.** It has an Agenda view: `ViewMode = "month" | "week" | "agenda"` (`Calendar.tsx:25`), `AgendaView`
   (`views/AgendaView.tsx`), the toolbar's three view buttons (`:215`). The first view is a fixed `useState<ViewMode>("month")`
   (`:66`): 52 px cells on a phone, with no room for an event's name.
3. **Folder icons.** `folderIconClass` (`file-manager/src/lib/entryPresentation.tsx:11-12`) paints an unselected folder
   `text-primary-container`, the accent's soft fill. Measured on 1.575.0 at 390x844 in Apricot dark it is 1.68:1 on the
   plain surface. From the theme's own values (`appearanceStore.ts`, `index.css`), icon against `surface`: Apricot
   light 1.34 to 1.78 (the pastels), Apricot dark 1.51 to 1.77 (the deep soft fills), Classic light 4.15 to 5.28 and
   Classic dark 5.73 to 5.79, because Classic's soft and strong are one colour. So only Apricot fails.
4. **System Log.** The time column is `w-[92px] shrink-0` (`Logs.tsx:235-239`), so at 390 px, where the text is larger
   on a coarse pointer, a time like "Dec 11, 10:42:31 PM" (`formatWhen`, `logFormat.ts:27-33`) wraps. The filter field's input carries its own `focus-visible:ring-2
   ring-inset` (`Logs.tsx:102`) inside the rounded `rounded-control` wrapper (`:92`), so the focus ring is a square drawn
   inside a rounded box.

## Decisions

All settled, none open.

- **The Code Editor on a touch-only phone hands text files to Notepad.** The owner, 2026-12-11, call 5 (b): "on a
  touch-only phone the Code Editor opens text files in Notepad's editor with a note saying why (Monaco does not support
  mobile browsers)". A touch-only phone is `useTouchOnly()` (kit) and a screen under 600 px wide; the add-on reads the
  width with a small local `matchMedia` hook (File Manager's `hooks/useMedia.ts` is the precedent: an add-on cannot
  import core's). In `openTargets`, for a file opened by the user (not `quiet`) whose bytes are at most 1 MiB, the Code
  Editor calls `system.intents.openApp("notepad", { openPath, root })` and loads no tab. A larger file stays in the
  Code Editor, because Notepad would send it straight back. When the hand-over leaves the Code Editor with no tab,
  it closes itself with `system.window.requestClose()`, as Notepad does after its own hand-over. The note is a
  `system.notify` of level `info`, as Notepad's "Too large for Notepad" is (`Notepad.tsx:36-41`): title "Opened in
  Notepad", body "Code Editor's editor, Monaco, does not support mobile browsers, so Notepad opened <file name>."
  Tabs restored from a saved session stay as they are. A laptop, a touch tablet and any mouse screen are unchanged.
- **Calendar opens on Agenda on a phone.** The owner, 2026-12-11, call 6 (b): as Android's Calendar opens on a schedule
  on a small screen. The first view is `agenda` when the screen is under 600 px at mount (`matchMedia("(max-width:
  599px)")`, read once in the `useState` initialiser), `month` otherwise. The user can still switch to Month or Week,
  and a turned screen does not change the view they chose. No new view is built.
- **Unselected folder icons use the accent's strong shade, `text-primary`.** The owner, 2026-12-11: "unselected folder
  icons get a darker shade that reaches 3:1". The shade is the one token the theme already holds to 4.5:1 as text on
  every surface up to `high` in all four looks (`contrast.test.ts`): in Apricot light the deep accent (5.4:1 on the
  surface, darker than the pastel's 1.3 to 1.8), in Apricot dark the pastel accent (8.8 to 12.2:1; the deep soft fill
  can never reach 3:1 on a dark surface, so "darker" holds in light mode only), and in Classic, where soft and strong
  are one colour, no change (4.15 to 5.8:1). A selected row keeps `text-on-primary-container` (brief 156).
- **System Log's time never wraps.** The time cell takes `whitespace-nowrap` and `min-w-[92px]` instead of a fixed
  width, so it grows to its text and the event and summary cells keep their own truncation. The filter field's focus
  ring moves to the rounded wrapper (`focus-within:ring-2 focus-within:ring-primary`, and no ring on the bare input), so
  it follows the box's corners (square in Classic, round in Apricot).

## Steps

1. Tests first, see each fail on today's code:
   - `CodeEditor.test.tsx`: on a touch-only phone, opening `a.txt` calls `openApp("notepad", …)` with the path and root,
     notifies, creates no tab and requests a close; a file over 1 MiB opens a tab as today; a mouse screen opens a tab.
   - A Calendar test (new `Calendar.test.tsx` or a view-state helper): under 600 px the first view is `agenda`, at 1280
     `month`.
   - `entryPresentation.test.tsx`: the unselected folder class is `text-primary`, not `text-primary-container`; the
     selected class is unchanged. Also measure, in the walk, the icon against the row in the list and the tree in Apricot
     light, Apricot dark, Classic light and Classic dark, at least 3:1 in each.
   - `Logs.test.tsx`: the time cell is `whitespace-nowrap`; the filter wrapper carries the focus ring and the input does not.
2. Build the four changes.
3. Walk at 390x844 in Apricot dark: Files with an unselected folder (list and Places sheet), Calendar on first open, a
   text file opened from Files into the Code Editor (Notepad opens with the note), System Log with a time that
   wrapped before; and a keyboard focus in the filter field. Files at 1280x800 in Apricot light and Classic dark. Read
   the shots.

## Files you OWN

- `apps/add-ons/code-editor/src/CodeEditor.tsx` and its test, a small `lib/useMedia.ts` there.
- `apps/add-ons/calendar/src/Calendar.tsx` and a test.
- `apps/add-ons/file-manager/src/lib/entryPresentation.tsx` and its test.
- `apps/add-ons/logs/src/Logs.tsx` and its test.
- Corpus: [small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md),
  [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- Notepad (it already accepts the payload and has its own hand-back for large files), the kit, core, the theme tokens.

## Acceptance

- [ ] At phone-390 touch, a text file opened into the Code Editor from Files opens in Notepad with the note; a file
      over 1 MiB stays in the Code Editor; at 1280 with a mouse nothing changes.
- [ ] Calendar's first view is Agenda at phone-390 and Month at 1280; Month and Week are still one tap away.
- [ ] An unselected folder icon measures at least 3:1 against its row, in the list and the tree, in Apricot light,
      Apricot dark, Classic light and Classic dark (the numbers in the outcome note).
- [ ] System Log's time does not wrap at 390 px, and the filter field's focus ring follows its rounded box.
- [ ] The new tests fail on today's code and pass after. Shots read. `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy (no kit change: nothing here touches `packages/ui`).

## Owner decisions

- 2026-12-11 (owner): call 5 (b) the Code Editor hands text files to Notepad on a touch-only phone; call 6 (b)
  Calendar opens on Agenda on a phone; unselected folder icons take a darker shade that reaches 3:1.

## Outcome (2026-12-11)

Built in ca67db40 (1.607.0), Ready for deploy, as decided. Walked before and after in the dev container with real taps.

| Folder icon against its row | Before | After |
|---|---|---|
| Apricot light, list / hovered row / tree | 1.92 / 1.59 / 1.84 | 5.86 / 4.86 / 5.60 |
| Apricot dark | 1.68 / 1.40 / 1.54 | 8.80 / 7.35 / 8.09 |
| Classic light | 5.87 / 5.09 / 5.52 | the same |
| Classic dark | 5.47 / 5.06 / 5.32 | the same |

- **Code Editor.** At 390x844 a tapped 13-byte `.ts` file opened in Notepad with the note and left no Code Editor window; a
  1.2 MB one opened in the Code Editor; at 1280x800 with a mouse the small one opened in the Code Editor too.
- **One change from the plan.** The phone test is a plain read when a file is opened (`lib/touchPhone.ts`, with the kit's
  `TOUCH_ONLY`), not a `useMedia` hook. The effect that opens a window's file depends on `openTargets`, so a subscribed
  value would have opened the file again when the phone turned past 600 px.
- **Calendar.** The first view is in `firstView.ts`, tested without a DOM. **To know:** Agenda has no way to add an event
  (its empty state says to switch to Month or Week), so on a phone adding one now takes one more tap.
- **System Log.** The time went from 92 px on two lines to 110 px on one at 390, and it was wrapping at 1280 as well. The
  focus ring follows the rounded box.
