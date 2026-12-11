---
summary: What the unslop pass changed in imbatranimOS's UI text and look: researched 2026-12-01 (brief 124), built 2026-12-05 (brief 152; the add-ons' 9 and 10 px text raised to 11 px by brief 153, 2026-12-10). The words are plain (126 findings, 106 Change, 6 Owner, 14 Keep; no AI vocabulary, no exclamation mark, no chatbot phrase); the tells are dashes in 73 rows and one thing named two ways. The look has 2 detector hits, both Keep (29 judged findings, 14 Change, 2 Owner, 13 Keep), and the shell and the kit are clean. The owner took every call's recommendation.
updated: 2026-12-10
---

# AI tells in imbatranimOS's text and look

Research for [brief 124](../briefs/done/124-find-the-ai-tells-in-the-ui-text.md), which changed nothing outside `corpus/`.
The owner approved [the todo](../todos/unslop-the-ui.md) (106 Change rows for the words, 14 for the look) on 2026-12-05
with each owner call's recommendation; [brief 152](../briefs/done/152-unslop-the-ui-text-and-look.md) built the rows
and calls 2, 3, 5 and 6, and [brief 153](../briefs/done/153-the-add-ons-text-reaches-11-px.md) built call 8 on 2026-12-10. The page
below is the research as written. Quoted strings are copied from the source as of 2026-12-01.

## Summary

| Part | Measure | Count |
|---|---|---|
| Words | Strings read (an AST pass over every string, JSX text run and template; those with a capital first letter or words and a space) | 3,524 of 11,675 |
| Words | Files read | 615 `.ts` and `.tsx` files (379 hold text) plus `apps/core/index.html` |
| Words | Findings | 126: 106 Change, 6 Owner, 14 Keep |
| Words | Change, by pattern (a row can carry two) | 13 (dashes): 73. 11 (one thing, two names): 21. 14 (colon as connector): 6. 27 (says nothing): 6. 17 (title case): 3. 23 (filler): 1. 26 (jargon): 1 |
| Look | Files given to the detector (3 `.css`, 1 `.html`, 422 `.ts`, 204 `.tsx`; 176 are tests) | 630 |
| Look | Detector hits, by rule | 2: `overused-font` 2 (both Keep) |
| Look | Judged findings | 29: 14 Change, 2 Owner, 13 Keep |

The writing is clean of the loud tells. A grep for `Oops`, `Whoops`, `Uh oh`, `Successfully`, `Something went wrong`,
`Please `, `Welcome to`, `Get started`, `Let's`, `Click here`, `!` in a string and the AI vocabulary matched nothing in
the UI. The slop is quiet: em dashes joining two sentences (73 rows, mostly in help text and server errors), one thing
worded two ways (your computer or this machine, Failed to or Could not, Files or File Manager, `mod+S` or `Ctrl+S`), and
five copies of "The request failed". The look is the same: the shell and the kit carry none of the board's rejected
forms, and the drift sits in the add-ons, which carry the old tracked-capital labels the board removed from the shell.

## What was searched

- **Words.** `apps/core/src/`, `apps/core/index.html`, `packages/ui/src/`, `apps/add-ons/*/src/` and `apps/backend/src/`
  (errors that reach the screen). Not searched: tests, comments, log lines, SQL, seed data. The page title is
  `ImbatranimOS` (`apps/core/index.html:7`); there is no meta description and no web manifest. App names and
  descriptions are in each add-on's `index.ts`.
- **Greps.** `—`, `–`, `…`, curly quotes (also as `’` and `&rsquo;`), `!` in strings, emoji ranges, the AI vocabulary
  (the skill's lists plus additionally, crucial, delve, enhance, seamless, robust, leverage, utilize, empower, elevate,
  unlock, journey, vibrant, effortless, powerful) and the UI phrases above. Only `unlock` matched, as a function name.
  Then the 3,524 candidates were read, every thing the interface names was listed with its names, and every candidate
  was checked against the twins, the direction file and board notes in `design/estate-redesign/`, and the glossary.
- **Look.** On 2026-12-01, from the repo root: `node <run folder>/impeccable/scripts/detect.mjs --json apps/core/src
  apps/core/index.html packages/ui/src apps/add-ons`. Stderr was empty (not degraded). Result: 2 hits. The repo has no
  `.impeccable` config and no `DESIGN.md`, so no config was loaded and the `--no-config` run was not needed. It reads
  `.tsx`, `.ts`, `.css` and `.html`; this repo has no PHP or other template. Then `border-l`, gradients, `animate-`,
  `uppercase` and `text-micro` were grepped by hand, and the shell's main components were read against the slop test.
- **Left out.** Vendored code, `node_modules`, `dist`, the Rust host and the docs site. Rendered checks (contrast at real
  sizes, overflow, motion) need a running app.
- **Not built.** The twins draw `Nothing matches this search.` and `Could not load this section.` The code has neither
  string (Start says `Nothing found`; Settings sections show no such line). Not a tell, noted for the next Settings pass.

## The words, before and after

| File and line | Today | Proposed | Pattern |
|---|---|---|---|
| `apps/core/src/modules/auth/SessionScreens.tsx:29` | `Anyone at this machine can uncover the screen — it hides your work, it does not protect it.` | `... uncover the screen. It hides your work, it does not protect it.` | 13 |
| `apps/core/src/modules/settings/Settings.tsx:85` | `Turn add-ons on or off. Disabled apps disappear from Start, search, and the desktop — their code never` | `Turn apps on or off. ... the desktop, and their code never` | 13, 11 |
| `apps/core/src/modules/settings/DefaultAppsSettings.tsx:50` | `right-click it in Files and choose` | `right-click it in File Manager and choose` | 11 |
| `apps/core/src/modules/settings/LinuxAppsSettings.tsx:34` | `"The request failed"` (also in 4 other files) | `"No reply from the server. Try again."` | 27 |
| `apps/core/src/modules/auth/SessionScreens.tsx:39` | `Sign out instead` | `Log off instead` | 11 |
| `apps/add-ons/clock/src/tabs/Alarms.tsx:185` | `alarms themselves are saved in your computer, so` | `alarms themselves are saved on this machine, so` | 11 |
| `apps/add-ons/file-manager/src/FileManager.tsx:1028` | `Failed to load directory.` | `Could not load this folder.` | 11 |
| `apps/add-ons/paint/src/Paint.tsx:550` | `content="Save (mod+S)"` (Code Editor says `Ctrl+S`) | `content="Save (Ctrl+S)"` | 11 |
| `apps/add-ons/notepad/src/components/NoteEditor.tsx:322` | `Save it in the same place as the document: a link can’t reach another root.` | `Save it in the same place as the document. A link can’t reach another root.` | 14 |
| `apps/core/src/shared/components/notifications/NotificationPanel.tsx:80` | `"Do Not Disturb is on" : "Do Not Disturb is off"` | `"Do not disturb is on" : "Do not disturb is off"` | 17 |
| `apps/add-ons/file-manager/src/components/PropertiesDialog.tsx:106` | `The walk hit its bound — the real total is larger.` | `Counting stopped at its limit. The real total is larger.` | 13, 26 |
| `apps/add-ons/calculator/src/components/Tape.tsx:30` | `Results land here — click one to reuse it.` | `Results appear here. Click one to reuse it.` | 13, 27 |
| `apps/add-ons/notepad/src/components/FormatToolbar.tsx:88` | `Insert an image from this machine — or just paste or drop one` | `Insert an image from this machine, or paste or drop one` | 13, 23 |
| `apps/add-ons/calendar/src/Calendar.tsx:36` | `"MMM D")} – ${end.format("D, YYYY")}` (an en dash in a date range) | `"MMM D")} to ${end.format("D, YYYY")}` | 13 |
| `apps/backend/src/modules/backup/backup.service.ts:649` | `The disk filled up while restoring — your home directory was left unchanged.` | `The disk filled up while restoring. Your home directory was left unchanged.` | 13 |

Why each one:

- **Dashes (13).** Pattern 13 bans em and en dashes; 73 rows replace one with a period or a comma and keep every fact. A
  `·` replaces the dash where a label and a value meet (`ClockBackground.tsx:46`, the banner at `RingingBanner.tsx:21`
  already writes `Alarm · ${entry.time}`).
- **Two names for one thing (11).** The shell says "this machine" (many strings); seven add-on lines say "your
  computer". `Failed to` has 8 uses against 31 of `Could not`. The app is `File Manager` (`file-manager/src/index.ts:7`)
  but the settings text sends people to "Files". The glossary says `*Log off* ends the session`, so the cover screen's
  `Sign out instead` is the same action under another name. `mod+S` is the kit's key syntax, shown raw.
- **No cause, no next step (27).** Five fallbacks say "The request failed" when the server sends no message. The
  proposal names what is known (no reply) and what to do.
- **Title case (17).** `Do Not Disturb`, `Folder Name` and `Image Version` are field or status labels; the board set
  those in sentence case, and `AboutMachine.tsx:75` already writes `Image version`.
- **Colons (14).** Six messages use a colon to join two clauses; the proposal ends the sentence.

Keep (each with its reason):

| File and line | Text | Reason |
|---|---|---|
| `apps/core/src/shared/components/taskbar/StartMenu.tsx:242,265,424,437` | `Search apps and files`, `Nothing found`, `Cover screen`, `Log off` | Word for word on the Start twins and in the direction file |
| `apps/core/src/modules/auth/LocalScreens.tsx:123` | `That did not work. Try again.` | Drawn on the sign-in twin; the critique called it plain but enough |
| `apps/core/src/modules/settings/Settings.tsx:73` | `Tune the look of ImbatranimOS.` | Drawn on the Settings twin; so are Theme, Mode, Accent and Wallpaper (`AppearanceSettings.tsx:57`) |
| `apps/add-ons/browser/src/index.ts:8` | `Browse the web through this machine` and the other descriptions the Start twin draws | Word for word on the twin |
| `apps/add-ons/code-editor/src/CodeEditor.tsx:591` | `Save As…`, `Don't Save` (`packages/ui/src/components/UnsavedChangesDialog.tsx:41`), `Empty Trash`, `Open with…` | Names of standard desktop actions, which the owner prefers familiar |
| `apps/core/src/modules/settings/BackupSettings.tsx:207` | `Choose a backup file…`, `Download…`, `Clean out…` | The ellipsis opens a picker or a confirmation |
| `apps/core/src/shared/components/CommandPalette.tsx:136` | `No results.`, `Type to search.` | Plain states |
| `apps/core/src/modules/settings/BackupSettings.tsx:95` | `Your browser is downloading the archive. Large volumes take a while.` | Names the fact and the wait |
| `apps/core/src/shared/components/lazyPart.tsx:25` | `Its code did not arrive. Try again, or reload the page if the OS was just updated.` | Names the cause and two next steps |
| `apps/backend/src/modules/backup/dto/backup.dto.ts:68` | `Type RESTORE to confirm — this replaces your home directory` | The Settings page gates on the word first (`BackupSettings.tsx:267`), so this text never reaches the screen |
| `apps/core/src/shared/store/appearanceStore.ts:99` | `Signal Orange` | An accent's proper name |
| `apps/add-ons/system-monitor/src/components/ProcessTable.tsx:66` | `Send SIGTERM` | A term of art |
| `apps/backend/src/modules/marketplace/marketplace.service.ts:890` | `✓ Installed` and `✗` in the install log | Status marks in a log, not emoji decoration (also `MenuButton.tsx:88`, a menu check) |
| `packages/ui/src/systemContext.tsx:14` | `useSystem() outside a SystemProvider — app components only run mounted by the compositor.` | A developer error thrown in code; also `createSystemHandle.ts:65` (`console.warn`) |

## The look, before and after

Both detector hits are Keep. The Change rows are hand-found.

| File and line | What is there | Verdict | Rule or test point |
|---|---|---|---|
| `apps/core/src/index.css:15,22` | `font-family: "Space Grotesk"` and `"Inter"` | Keep: Space Grotesk is Classic's locked font and Inter the content face (`decisions-themes.md`, "Figtree is Apricot's UI font"); the critique dismissed `overused-font` | Detector `overused-font` |
| `apps/core/src/modules/settings/InstallFromUrl.tsx:115,166` | A note with `border-l-2` in `border-error` or `border-primary` | Change: `border` on all sides in the same colour; the detector missed it at 2 px | Side stripe |
| `apps/add-ons/clock/src/tabs/Alarms.tsx:177` and 11 more rows | A label set with `tracking-wider uppercase` over sentence-case text ("New alarm", "World clocks", "Notes", "Apply to") | Change: drop the two classes. The board's rule 14 (2026-11-13) made field and group labels sentence case and untracked; core and the kit follow it, these add-ons were not drawn and did not | All-caps tracked label |
| `apps/core/src/modules/auth/AuthShell.tsx:21` | A radial halo and a dot grid behind the sign-in card | Keep: today's ground, dismissed by the critique (`codex-grid-background`) | Glow, halo |
| `apps/add-ons/calendar/src/eventStyle.ts:11` | `border-l-sky-500` and five more colours as an event's left edge | Keep: the stripe carries the event's colour, the usual calendar form, not a card accent | Side stripe |
| `apps/core/src/shared/components/taskbar/Taskbar.tsx:104` | One-sided hairlines between taskbar parts, panes and the scroll track (`StartMenu.tsx:356`, `ScrollArea.tsx:24`, `FileManager.tsx:991`) | Keep: dividers on a 1 px line, not coloured stripes | Side stripe |
| `apps/core/src/shared/components/desktop/wallpapers.ts:34` | The sunset-hills sky and sun as gradients | Keep: the wallpaper is the drawn picture, not text or a card | Gradient |
| `apps/core/src/shared/components/taskbar/StartMenu.tsx:360` | A `mask-image` fade at the foot of the A-Z list (also `Settings.tsx:69`) | Keep: the scroll cue the judge's ruling 2 asked for | Gradient |
| `apps/add-ons/sticky-notes/src/DesktopNote.tsx:186` | A two-tone triangle at the note's corner | Keep: the resize handle | Gradient |
| `apps/add-ons/notepad/src/components/FormatToolbar.tsx:102` | `motion-safe:animate-pulse` on the image icon while it uploads | Keep: one busy cue, off under reduced motion | Pulsing |
| `apps/add-ons/file-manager/src/components/PreviewPane.tsx:51` | An icon over a line of text in an empty state | Keep: the standard empty state | Icon over heading |
| `apps/core/src/modules/settings/Settings.tsx:83` | A section icon beside the heading | Keep: beside, not stacked; the critique dismissed `icon-tile-stack` | Icon tile |
| `apps/core/src/index.css:74` | `--k-shadow-card` under a 1 px edge on Start, windows and the sign-in card | Keep: the critique dismissed `gpt-thin-border-wide-shadow`; "an edge plus lift on floating layers" is a stated strength | Thin border, wide shadow |

Searched and not found: gradient text, a purple-to-blue palette (the accent is apricot), eyebrow chips (one root chip at
`NoteEditor.tsx:519`, see owner call 7), numbered section labels, bounce easing, emoji used as icons (icons are
Lucide), all-caps body text. Cards in cards: the Settings and Start panels carry tiles on a pane, drawn on the twins.

## Owner calls

Answered 2026-12-05: the owner took each recommendation.


1. **Curly quotes and apostrophes.** 23 lines in 19 files use `’` or `“ ”` (22 by the AST, plus `&rsquo;` at
   `StartupSettings.tsx:54`); about 39 UI lines use a straight apostrophe (30 in strings, 9 as `&apos;`), and backend
   messages use straight ones (36). Estate-wide call; recommend keep (the approved board chose them: the sign-in twin
   draws `Enter this machine’s password.`, while `LocalScreens.tsx:130` is straight).
2. **US or UK spelling.** US: `Minimize` and `Maximize` (`Window.tsx:399,404`, `TaskbarContextMenu.tsx:80,81`),
   `(minimized)` (`AltTabSwitcher.tsx:166`), `maximized` (`useWindowHotkeys.ts:201,208`). UK: `Minimise`, `Maximise`
   (`useWindowHotkeys.ts:159,166,208`, and the twins' `aria-label`s), `colour` on 12 lines (`Paint.tsx:91`, `DesktopNote.tsx:110`).
   - Go UK: 7 edits. Go US: 12 more, and it disagrees with the twins.
   - Recommendation: UK. The board drew it and most strings use it.
3. **Title case in menus.** 16 lines in 4 files: Code Editor's menu (`CodeEditor.tsx:579` `New File…`, `Go to Line…`, `Word
   Wrap`, `Format on Save`), the File Manager (`buildMenuItems.tsx:134` `New Folder`, `New Document`) and the new-file
   names (`newFileTemplates.ts:16` `Untitled Spreadsheet`), next to `Open with…` and `Extract all…` in the same menus.
   - Keep: Windows and VS Code menus are title case, and the owner prefers familiar.
   - Sentence case: one rule with the labels the board set, and the menus stop mixing.
   - Recommendation: sentence case, except the standard names listed under Keep.
4. **A dash as an empty cell.** 13 lines in 9 files (`PropertiesDialog.tsx:25,27,117`, `FileList.tsx:210`,
   `TrashDialog.tsx:21`, `history.ts:24`, `StatsWidget.tsx:42,49`, `ProcessTable.tsx:147`, `units.ts:112`,
   `ImageViewer.tsx:461`, `Settings.tsx:194`).
   - Keep: a table cell left blank reads as empty on every desktop, and a word ("none") would misstate a folder's size.
   - Replace with "none" or "unknown".
   - Recommendation: keep.
5. **Contractions.** 35 strings use `n't` (`Couldn't`, `didn't`, `can't`) and 47 spell it out (`did not`, `could not`), with
   `Cannot` (5) and `Could not` (31) as titles. Recommend spelling out in errors, as the drawn `That did not work.`
   does; about 10 edits. Or leave it: both read plain.
6. **The start-up screen's cute line.** `AuthGate.tsx:81` shows `Starting up…` over `Waking the machine.` while the session
   check runs. Keep (a voice choice, and the line is short) or change to `Checking your session.` Recommendation: change.
7. **Tracked capitals outside plain labels.** 19 more lines in the add-ons: tabs (`Clock.tsx:95`, `SystemMonitor.tsx:65`),
   column heads (`ProcessTable.tsx:113`), weekday heads (`MonthView.tsx:27`), the root chip (`NoteEditor.tsx:519`).
   - Keep as they are: heads and chips read as caps in most desktop apps.
   - Sentence case and untracked, as rule 14: one label style.
   - Recommendation: keep; the board's rule is for field and group labels, and these are not drawn.
8. **9 and 10 px text in the add-ons.** `text-micro` and `text-tiny` on 72 lines in 35 files; the board's 11 px floor is
   for the shell. Raising them changes every add-on's density and needs a rendered check. Recommendation: leave to a brief
   that runs the add-ons in the dev container.

## What the pass would do

- **Files.** 68 files: 63 source files (6 in `apps/backend`), the one test `apps/add-ons/file-manager/src/FileManager.test.tsx`
  (line 293 asserts `Failed to upload 1 file: two.txt.`) and, for the look, the 11 files in the todo's look tables
  (7 of them also hold word changes). The owner calls add files only if taken.
- **Tests and selectors.** Only that one test line moves. The other strings were grepped across `*.test.ts*`,
  `*.spec.ts` and `e2e/`: `backup.brief80.spec.ts:136` and `git.brief76.spec.ts:328` match text before the dash, and
  `MarketplaceSettings.test.tsx:411` matches the text before the colon, so none breaks.
- **Deploy.** The OS ships as one container with the desktop and the API, and the pass touches backend messages, so it
  needs the server phase: `node cli.ts imbatranim-os server` from vps-deploy (`status.md`: "Deploy. `vps-deploy` redeployed it").
- **Size.** Sonnet, two commits: one for the words, one for the look, each ending with `npm run check` once and
  `npm run version:bump -- --stage` before the commit. Almost every row is a one-line text edit.
