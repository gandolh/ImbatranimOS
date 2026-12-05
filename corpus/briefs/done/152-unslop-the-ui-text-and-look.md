# Brief 152: Unslop the UI text and look

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: one-line text and class edits, and the tests that assert them.

Promoted 2026-12-05 from [the unslop todo](../../todos/unslop-the-ui.md), researched in
[brief 124](124-find-the-ai-tells-in-the-ui-text.md) and [ai-tells.md](../../wiki/ai-tells.md). The owner approved it
with each owner call's recommendation.

## Context

Brief 124 read the shell, the kit, the add-ons and the server messages that reach the screen for AI tells and changed
nothing. The words were plain; the tells were dashes in 73 rows and one thing named two ways (Files and File Manager,
your computer and this machine, Failed to and Could not). The look had two side stripes on Settings' install notes and
twelve all-caps tracked labels against [ui-conventions.md](../../wiki/ui-conventions.md) rule 14. Every row in the
todo quotes its line and its replacement.

## Decisions

All settled; the owner took each recommendation.

1. **Curly quotes:** kept as they are, the estate's call.
2. **UK spelling:** `Minimise`, `Maximise`, `minimised`, `maximised` in the title bar, the taskbar menu, Alt+Tab and the
   shortcut list, as the board drew them.
3. **Title case in menus:** sentence case in Code Editor's menus, except the standard names (`Save As…`,
   `Don't Save`, `Empty Trash`, `Open with…`). Brief 127 had already moved the File Manager's New menu.
4. **A dash as an empty cell:** kept.
5. **Contractions:** spelled out in error text, as the drawn `That did not work.` does.
6. **The start-up line:** `Waking the machine.` becomes `Checking your session.`
7. **Tracked capitals outside plain labels:** kept (tabs, column heads, weekday heads, the root chip).
8. **9 and 10 px text in the add-ons:** left to a brief that runs the add-ons in the dev container
   ([brief 153](../todo/153-the-add-ons-text-reaches-11-px.md)).

## Files you OWN

- Every file a todo row names, and the files of calls 2, 3, 5 and 6, with the tests that assert their text.
- Corpus: [the todo](../../todos/unslop-the-ui.md), [ai-tells.md](../../wiki/ai-tells.md),
  [status.md](../../wiki/status.md), [log.md](../../log.md), [index.md](../../index.md).

## Files you must NOT touch

- `vendor/house-style/`, the theme tokens, any phrase other code matches on.

## Acceptance

- [ ] Every Change row and every taken call is in the code; the tests that asserted the old text assert the new.
- [ ] `npm run check` exits 0 but for the backend's known tar-symlink failures; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy: the pass changes backend messages too.

## Owner decisions

- Asked 2026-12-05 (owner): "also approved the unslop thing". Each call takes its recommendation.

## Outcome (2026-12-05)

Built as briefed. A script read the todo's 103 word rows (106 Change, less the three that briefs 127 and 130 took),
found each "Today" text at or near its line and put the proposal in its place; two had drifted (`FileManager.tsx` 509 to
513 and 1028 to 1046) and the test row to line 362. The look's 14 rows: Settings' two install notes take a full 1 px
edge instead of the 2 px left stripe, and twelve labels drop `tracking-wider uppercase` (Playlist's `tracking-wide`),
three of them also moving from `text-tiny` to `text-label`.

The calls: seven UK spellings (`Window.tsx`, `TaskbarContextMenu.tsx`, `AltTabSwitcher.tsx`, `useWindowHotkeys.ts`), and
`focusIntoWindow.test.ts`'s fixture title with them; eight Code Editor menu labels in sentence case (`New file…`,
`New folder…`, `Close tab`, `Go to line…`, `Find in files…`, `Format document`, `Word wrap`, `Format on save`);
23 contractions spelled out in error text across 17 files (the shell's notifications and refusals, Snipping Tool,
Image Viewer and seven backend exception messages); `AuthGate.tsx` says `Checking your session.`

Tests that moved: `FileManager.test.tsx` (the todo's row), and for call 5 `ImageViewer.test.tsx`, `prefs.test.ts`,
`KitAppHost.test.tsx`, `NativeAppHost.test.tsx`, `RefusalPanel.test.tsx`, `kitHooks.test.tsx`,
`InstallFromUrl.test.tsx` and `linux-apps.service.spec.ts`. Three more that the research's grep missed, because they
assert the separator itself: `mediaError.test.ts` (twice, `ep1.mkv. `) and `logFormat.test.ts` (`msg · detail`).

**Ticket:** none moved; the board was not reachable from this session.
**Commits:** this commit.
**Checks run:** `npm run check`: typecheck, lint, format and conventions pass; the backend's tests fail only on the same
3 archive and backup tar-symlink tests as for briefs 150 and 151 (this container's `tar` wrapper), and its e2e suite
passes 226 of 226. Turbo stopped the other workspaces there, so they ran on their own: the first run failed on the
three separator tests above, and after moving them every workspace passes (the desktop 927, the kit 141, the add-ons
each). `bash corpus/lint.sh` OK.
**Checks skipped:** a walk in the dev container's desktop (its Docker is not in this session).
**Owner steps:** `node cli.ts imbatranim-os server` from vps-deploy.
