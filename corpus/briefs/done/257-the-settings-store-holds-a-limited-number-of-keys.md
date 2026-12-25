# Brief 257: The settings store holds a limited number of keys

**Depends on:** none.

**Builder:** Sonnet: one check inside a transaction that exists, and its tests.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

The desktop's settings are kept as keys with a text of up to 256 KB each. How many keys there may be has no limit, so
a bug that makes up new names could fill the disk one write at a time. This adds the limit.

`PUT /api/prefs` checks the length of a key and of a value (`apps/backend/src/modules/prefs/dto/prefs.dto.ts:13-31`)
and not their number. The body's limit of 16 MB (`apps/backend/src/main.ts:33`) bounds one write and not the sum of
many. A `MAX_PREF_KEYS` of 32 was documented once and never checked; brief 188 removed the name. The desktop has ten
keys (`DOTFILE_KEYS` in `apps/core/src/lib/prefs.ts`), and nothing else writes there. Read in the code; no store ever
grew.

## Decisions

All settled. None is open.

- **The limit is on what the store holds, 256 keys, not on one write.** Only the total can fill the disk. 256 is far
  above the ten that exist and comes to 64 MB at the very most.
- **Only a write that adds a key past the limit is refused.** A change of a key that is there always goes through, so
  no setting that works today stops working.
- **Refused whole, with a 400,** inside the transaction `put` already has. The desktop shows the notice it has for a
  refused write, "Could not save your settings" (`apps/core/src/lib/prefs.ts:138-144`), so no new words.
- **Stored data stays as it is.** No row is removed or counted down, also not in a store that is past the limit
  already.

## Files you OWN

- `apps/backend/src/modules/prefs/prefs.service.ts`, `apps/backend/src/modules/prefs/dto/prefs.dto.ts`, a new spec
  file beside them

## Files you must NOT touch

- `apps/core/`, the database's schema

## What to do

1. Show it first: a spec on a throwaway database that writes 300 new keys. All are kept today.
2. Count inside the transaction, after the writes. When the count is over the limit and the write added a key, throw,
   so that everything of that write is rolled back and no listener is told.
3. Tests: the 257th key refused with the other keys of its write; a changed value at the limit; a store that already
   holds 300 keys, where a change goes through.

## Acceptance

- The two spec files the module has today, `apps/backend/src/modules/prefs/prefs.brief49.spec.ts` and
  `apps/backend/src/modules/prefs/prefs.change.spec.ts`, pass unchanged.
- On a throwaway copy with invented settings, every row is the same before and after a refused write.
- In a real browser on a fresh machine, a change of the wallpaper and of the accent is still there after a reload.
- `npm run check` exits 0.

## Outcome (2026-12-25)

Built as written, 1.783.0. The settings store holds at most 256 keys. Ready for deploy (`server`).

- **Where things are.** `PrefsService.put` counts the rows before and after its writes, inside the transaction it had. When
  the write added a key and there are more than `MAX_PREF_KEYS` (`prefs.dto.ts`), it throws a 400. Everything of that write
  is rolled back, and no listener is told.
- **No stored row is removed,** also not in a store that holds more than 256 already. There every change of a key goes
  through, and only a new key is refused.
- **Tests first,** in `prefs.key-limit.spec.ts` on a throwaway database: 300 new keys were all kept, the 257th was taken with
  the rest of its write, and a store with 300 took another. Then each rule was broken once and seen by a test: the count
  taken only before the writes, a change counted as a new key, one key too few, no transaction. The module's two spec
  files pass unchanged.
- **By hand in a real browser,** on a throwaway machine: another accent and another wallpaper were there after a reload with
  the browser's own copy deleted. 300 new keys in one write gave a 400, and every row was the same before and after. In a
  store filled up to 256, one new key was refused together with the change beside it, and choosing another accent in
  Settings still worked.

The full `npm run check` runs once, after the last of briefs 259, 260, 249, 253, 254, 257 and 258; the last one's outcome
has the result.
