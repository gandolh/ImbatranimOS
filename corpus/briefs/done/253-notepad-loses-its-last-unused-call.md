# Brief 253: Notepad has no call that nobody uses

**Depends on:** none.

**Builder:** Sonnet: two functions go.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Notepad still carries a query that makes a folder, and nothing in the app calls it. Brief 188 took out nine such
exports and missed this pair, because Files has two of the same names.

`useCreateDirectoryMutation` is at `apps/add-ons/notepad/src/queries/notepadQueries.ts:55` and the `createDirectory`
it calls at `apps/add-ons/notepad/src/api/notepadApi.ts:87`. A search over the add-on finds no other use. Read in the
code.

## Decisions

All settled. None is open.

- **Both go, with the imports only they need.** The route they call stays, because Files uses it.
- **Nothing a person can do changes:** Notepad never showed a button for it.

## Files you OWN

- `apps/add-ons/notepad/src/queries/notepadQueries.ts`, `apps/add-ons/notepad/src/api/notepadApi.ts`

## Files you must NOT touch

- `apps/add-ons/file-manager/`, `apps/backend/`

## What to do

1. Search the whole repository for both names once more and tell Files' two apart from Notepad's.
2. Take them out.

## Acceptance

- Notepad's tests pass unchanged, and Files still makes a folder in the desktop.
- `npm run check` exits 0.

## Outcome (2026-12-25)

Built as written, 1.781.0. A person sees nothing of it, so it goes along with the next deploy.

- **Searched first,** for both names in the whole repository. Files has its own two (`filesApi.ts` and `filesQueries.ts`),
  and `FileManager.tsx` uses them. The backend's `createDirectory` is the route they call. Notepad's two had no caller.
- **Gone:** `useCreateDirectoryMutation` in `notepadQueries.ts`, `createDirectory` in `notepadApi.ts`, and its import. The
  other imports of both files are still needed.
- **By hand in the running desktop:** New Folder in Files still makes a folder on the disk.

Notepad's tests pass unchanged. The full `npm run check` runs once, after the last of briefs 259, 260, 249, 253, 254, 257
and 258; the last one's outcome has the result.
