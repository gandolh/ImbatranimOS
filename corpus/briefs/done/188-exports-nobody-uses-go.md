# Brief 188: Exports nobody uses go

**Depends on:** none.

**Builder:** Sonnet: deletions with a check after each.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by an improvements sweep over the estate's repos. The code was read again before filing. Line numbers
are from that day.

## Context

Eleven exported names appear nowhere but in their own file, four of them Notepad's old file queries. They go.

Found on 2026-12-22 by listing every export and searching the repo for its name, tests included:

- `apps/add-ons/file-manager/src/lib/openWith.ts`: `resolveOpen`
- `apps/add-ons/media-player/src/hooks/useTrackDurations.ts`: `MAX_PROBES`
- `apps/add-ons/notepad/src/lib/notepadRoot.ts`: `NOTEPAD_ROOTS`
- `apps/add-ons/notepad/src/lib/formatActions.ts`: `FormatDescriptor`
- `apps/add-ons/notepad/src/queries/notepadQueries.ts`: `useNotesQuery`, `useCreateFileMutation`,
  `useDeleteFileMutation`, `useDeleteDirectoryMutation`
- `apps/backend/src/modules/linux-apps/dbus/notifications.ts`: `CLOSED_EXPIRED`
- `apps/backend/src/modules/prefs/dto/prefs.dto.ts`: `MAX_PREF_KEYS`
- `apps/core/src/lib/prefs.ts`: `prefsCacheForTest`

Two files hide from such a search. `useTrackDurations.ts:35` and `packages/ui/src/hooks/systemHooks.tsx:163,177` hold a
raw NUL byte between the quotes of `join("…")`, so git and most search tools take them for binary files, and a change in
them shows no diff.

## Decisions

All settled. None is open.

- **First write the NUL byte as `"\0"`** in both files. The text at run time is the same. Then search.
- **Delete the code, or only the word `export`** where the same file uses the name.
- **A constant that names one value of a standard's list** (`CLOSED_EXPIRED`) stays if the others beside it are used.
- **The backend's routes stay**, also those only the old queries called. The outcome note lists them.

## Files you OWN

- The files above

## Files you must NOT touch

- `packages/`, apart from the two lines in `systemHooks.tsx`

## What to do

1. Replace the raw bytes. `git diff --stat` then counts lines for both files.
2. For each name, search this repo and imbatranim-apps again, then delete.
3. Follow what becomes unused because of it, one level down.

## Acceptance

- None of the names is left, except where the file itself uses it.
- `npm run check` exits 0. Nothing to deploy on its own.

---

## Outcome (2026-12-24)

Built in one commit, "Nine exports nobody uses are gone (brief 188)", 1.727.0. Nothing to deploy on its own.

**The NUL bytes.** All three are now written as `"\0"`: one in `useTrackDurations.ts`, two in `systemHooks.tsx`. No other
tracked source file holds one. Read from the code before and after, `["a", "b"].join(…)` gives the character codes 97, 0,
98 at all three places, and nothing else in the two files moved. This commit still shows both as binary, since the old
side holds the byte; from the next change on, git counts their lines.

**The names,** each searched again in this repo (tests, docs and corpus too) and in imbatranim-apps. None is used in
either.

| Name | What happened |
| --- | --- |
| `resolveOpen` | deleted, with the type `Resolution` that only it used |
| `MAX_PROBES` | only the word `export` went; its own file uses it |
| `NOTEPAD_ROOTS` | deleted |
| `FormatDescriptor` | deleted |
| `useNotesQuery` | deleted, with `fetchNotes` |
| `useCreateFileMutation` | deleted, with `createFile` in `notepadApi.ts` |
| `useDeleteFileMutation` | deleted, with `deleteFile` in `notepadApi.ts` |
| `useDeleteDirectoryMutation` | deleted, with `deleteDirectory` in `notepadApi.ts` |
| `CLOSED_EXPIRED` | kept: the two reasons beside it are used |
| `MAX_PREF_KEYS` | deleted; no code ever checked it |
| `prefsCacheForTest` | deleted |

**The backend's routes stay.** The old queries called `GET /api/files`, `PUT /api/files/content` and
`DELETE /api/files`. None is left without a caller: Files lists and deletes with them, and Notepad saves with the second.

**Left as it was.** Notepad's `useCreateDirectoryMutation` and the `createDirectory` it calls have no caller either. The
sweep missed them, because Files has functions of the same names. They are not on this brief's list.

**Checks.** `npm run check:fast` exit 0. The tests of Notepad (187), Files (147) and Media Player (67), the kit's
`systemHooks` (9), the desktop's settings store (23), and the backend's settings and D-Bus modules (67) pass. knip exit
0. The full `npm run check` ran once for this brief and brief 182 together: its result is in brief 182's outcome.
