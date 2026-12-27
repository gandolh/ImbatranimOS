---
title: What the unused-exports and git briefs left
created: 2026-12-24
status: promoted
tags: [backend, notepad, git]
---

# What the unused-exports and git briefs left

Promoted on 2026-12-24 to [brief 253](../briefs/done/253-notepad-loses-its-last-unused-call.md) and [brief
257](../briefs/done/257-the-settings-store-holds-a-limited-number-of-keys.md). What is still open is marked below.

Left by [brief 188](../briefs/done/188-exports-nobody-uses-go.md) and
[brief 182](../briefs/done/182-git-works-in-a-folder-inside-a-repository.md). None of it is urgent.

1. **Notepad still has one query nobody calls.** `useCreateDirectoryMutation` in
   `apps/add-ons/notepad/src/queries/notepadQueries.ts`, and the `createDirectory` it calls. The sweep behind brief 188
   missed them because Files has the same two names.
2. **One settings write has no limit on its number of keys.** `MAX_PREF_KEYS` was documented as that limit and no code
   ever checked it; brief 188 removed the name. Only the 16 MB limit on a request's body applies (`main.ts`). Worth a
   look: is a real limit wanted, and where.
3. **A branch without the opened folder removes it.** Git now runs at the repository's top. With `proj/sub` open, a
   switch to a branch that has no `sub` deletes the folder, and the next call for `proj/sub` answers 404. The Git app
   avoids it by asking with `top` after its first status; that is imbatranim-apps' brief 30.
4. **`check:conventions` needs a git repository.** `depcruise --cache` fails in a copy of the tree that isn't one. A
   scratch copy gets `git init` and one commit first.

Closed on 2026-12-27: no point is open. The branch without the opened folder is settled on this side (the Git app names the
repository's top in every call), and the note about `check:conventions` is in `CLAUDE.md`.
