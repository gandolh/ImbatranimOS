---
title: What the log-off and screen-reader briefs left
created: 2026-12-24
status: open
---

Promoted on 2026-12-24 to [brief 254](../briefs/todo/254-two-command-sources-of-one-name-fail-a-test.md), [brief
255](../briefs/todo/255-three-pages-say-what-the-code-does.md) and [brief
280](../briefs/blocked/280-search-results-in-start-have-their-icon.md) (waits for its drawing). What is still open is
marked below.

Left by briefs 228 (Log off asks about unsaved text) and 232 (the Terminal's switch for screen readers). None of it
blocks them.

**For the owner to say**

- (Settled 2026-12-24: it goes back, as brief 228 built it. Changes from the open todos show a person nothing new.)
  After a "Cancel" the asked window goes back to where it was, minimised or on its workspace.
- (Still open.) **Nobody listened to the switch.** Brief 232's walk read the accessibility tree; no screen reader ran. A try with
  Orca or NVDA on a real session is still open.

**Faults and gaps**

- `apps/core/src/manifest.ts` takes one command source for each group and drops a second without a word. Brief 232
  joined the Terminal's two switches into one source to get around it. A second source should either be joined there or
  refused with a message a developer sees.
- The switch rows in Start's search ("Screen reader support in the Terminal", and the older notify switch) have an
  empty icon tile.
- `corpus/wiki/ui-conventions.md` still shows `useUnsavedGuard(windowId, dirty, name)` and an old path.
- `packages/ui/src/hooks/systemHooks.tsx` holds two NUL bytes (the separator in two `join()` calls), so git counts the
  file as binary: `git grep` and `git diff` hide its lines. Writing the separator as an escape in the source
  (`"\0"`) keeps the behaviour and gives the diff back.
- The second press of Log off while a question stands was tried by calling `logOff` in the page: Ctrl+Alt+End opens
  nothing over the question. A failed save was not walked; a test has it with the real dialog.

**Tests that fail when the machine is busy** (for the list in
[tests-that-fail-when-the-machine-is-busy](tests-that-fail-when-the-machine-is-busy.md))

- `apps/backend/test/marketplace.e2e-spec.ts`, near line 384: a 503 where a service app's server starts, once in a
  forced run at a load of 13 to 19; the file passed three times alone.
- `apps/core/src/shared/components/taskbar/WindowsButton.test.tsx`, "shows 0 with no windows": again once in a forced
  run on 2026-12-24, its `waitFor` ran out after 1.1 s.

**For a builder**

- A test's `.click()` runs promises after the whole click; a real click runs them between its listeners. Walk anything
  that acts on a dialog's answer.
- In a walk, a Terminal window's title is `~`, not "Terminal", and Files' icon is named "File Manager".
