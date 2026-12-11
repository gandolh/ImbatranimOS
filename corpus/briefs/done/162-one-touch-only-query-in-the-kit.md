# Brief 162: One touch-only query, in the kit

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: a small export in `packages/ui` and four call-site swaps, with a unit test.

Filed 2026-12-11 from two items of
[small-screen-leftovers-from-briefs-132-135.md](../../todos/small-screen-leftovers-from-briefs-132-135.md): "Three
copies of the touch-only media query" and "A fourth copy of the touch-only query, in the kit's Tooltip.tsx".

## Context

The string `(hover: none) and (pointer: coarse)` and a `useSyncExternalStore` hook over it exist four times:
`apps/core/src/shared/lib/touchOnly.ts` (with its use in core's `useMedia.ts`), `apps/add-ons/file-manager/src/hooks/useMedia.ts`
(`TOUCH_ONLY`), `apps/add-ons/repl-interpreter/src/hooks/useTouchOnly.ts` and `packages/ui/src/components/Tooltip.tsx:32`.
The add-on boundary bans importing core's copy, so each add-on grew its own. The kit is the one module every
workspace may import.

## Decisions

All settled, none open. The controller's calls (2026-12-11):

- `packages/ui` exports `TOUCH_ONLY` (the query string) and `useTouchOnly()` (a `useSyncExternalStore` over
  `matchMedia`, false where `matchMedia` is missing). Core, both add-ons and the kit's Tooltip use them; the copies and
  the hook that only wrapped one (`repl-interpreter`'s `useTouchOnly.ts`) are deleted. A general `useMedia(query)` that
  a workspace uses for other queries (`PHONE`) stays and no longer carries a touch query.
- Core's non-hook `isTouchOnly()` stays in `touchOnly.ts` and reads `TOUCH_ONLY` from the kit. Core's marketplace
  `sharedKit.ts` lists the two new exports so kit apps get them.
- The Tailwind class strings with the inline `[@media(hover:none)_and_(pointer:coarse)]` variant (briefs 142 and 160)
  stay: Tailwind needs literal class names.
- `SHARED_KIT_VERSION` stays at 1: marketplace/README.md says a new export doesn't count as a breaking change.
- No walk: nothing visible changes. Regression: the touch e2e specs of briefs 158 to 160 pass unchanged.

## Steps

1. A kit unit test of `useTouchOnly` (matches, doesn't match, change event, unsubscribes, no `matchMedia`); see it fail
   (no hook exists), then build it.
2. `packages/ui/src/hooks/useTouchOnly.ts`, exported from `index.ts`; Tooltip imports `TOUCH_ONLY`.
3. Swap core (`touchOnly.ts`, `FilePicker.tsx`, `marketplace/sharedKit.ts`), the File Manager (`FileManager.tsx`,
   `Breadcrumb.tsx`, `SearchBox.tsx`, `hooks/useMedia.ts`) and the Terminal (`ExtraKeys.tsx`); delete the copies.
4. Re-run `shortcuts.spec.ts`, `filePicker.spec.ts` and `files.spec.ts`, one project at a time.

## Files you OWN

- `packages/ui/src/hooks/useTouchOnly.ts` and its test, `packages/ui/src/index.ts`, `components/Tooltip.tsx`.
- The core, File Manager and Terminal files listed in step 3.
- Corpus: the todo above, [log.md](../../log.md).

## Acceptance

- [x] One `TOUCH_ONLY` string and one touch hook outside the literal Tailwind class strings.
- [x] The new unit test fails first and passes; the touch e2e specs pass unchanged.
- [x] `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- Push imbatranim-apps to afd1bcc first (main pins it), `kit:sync` to this brief's code commit (it also covers briefs
  160 and 157), then `node cli.ts imbatranim-os server` from vps-deploy.

## Outcome (2026-12-11, 1.594.0, ready for deploy)

`packages/ui` exports `TOUCH_ONLY` and `useTouchOnly()` (`hooks/useTouchOnly.ts`). Core's `FilePicker`, the File Manager
(`FileManager`, `Breadcrumb`, `SearchBox`), the Terminal's `ExtraKeys` and the kit's `Tooltip` use them; the Terminal's
own hook and the File Manager's and core's `TOUCH_ONLY` strings are gone. Core's `isTouchOnly()` reads the kit's string,
and core's `marketplace/sharedKit.ts` lists the two exports. `useMedia(PHONE)` stays where it is used. The kit test
failed first (no hook) and passes. `shortcuts`, `filePicker` and `files` e2e pass unchanged on phone-390 and
desktop-1280 (the specs skip the other project by design). `SHARED_KIT_VERSION` stays 1: a new export doesn't count.
Deviation: the Terminal hook's deletion landed in the promote commit 683b659b, not the code commit 1ef946df.
Owner steps: push imbatranim-apps to afd1bcc; `kit:sync` to `1ef946df` (covers 160 and 157); then `server`.
