# Brief 174: The kiosk ISO and its notes go

**Depends on:** nothing.

**Builder:** Sonnet: a folder deleted and the lines that name it reworded.

**Before you start:** run `brief-board guide`.

## Context

On 2026-12-15 the owner retired the kiosk and every bootable ISO plan: imbatranimOS is a server installed on an
existing operating system, in a container for now (natively later), under an unprivileged system user, opened from a
browser on another device or on the host itself
([decisions-estate-era.md](../../wiki/decisions-estate-era.md), "No ISO"). Asked the same day, the owner chose to
remove the `iso/` folder rather than keep it as a record; git history keeps the old build.

`iso/` holds 14 files that build the old kiosk ISO on Alpine 3.22, whose Node (23.11.1) is unsupported. Outside it,
these name it, the kiosk or the server ISO (`git grep -n -I -i -E 'kiosk|server iso|iso build|(^|[^a-z])iso/' -- ':!corpus' ':!iso' ':!vendor' ':!apps/wayland-host/vendor'`, 2026-12-15). Dates written as ISO strings, and the docs site's "ISO era" history pages, are not about it:

| Where | What it says today | To |
|---|---|---|
| `.prettierignore:18`, `eslint.config.mjs:24` | ignore `iso/` | the entries go |
| `.prettierignore:15` | the comment "…, the Nix image setup and the ISO build are not TypeScript" | without the ISO build |
| `CLAUDE.md:29` | "`apps/wayland-host`, `infrastructure/nix` and `iso/` are not TypeScript" | without `iso/` |
| `README.md:71` | the `iso/` row of the layout table | the row goes |
| `docs/README.md:17` | a link to `iso/README.md` | the line goes |
| `docs/getting-started.md:47` | "standalone, behind a reverse proxy on a shared domain, and on the server ISO" | without the ISO |
| `docs/getting-started.md:93-95` | the section "The server ISO (planned)" | a short section "Where it runs", below |
| `docs/backup.md:18` | "It works everywhere, including the server ISO and a hosted instance" | without the server ISO |
| `infrastructure/README.md:162` | "… deploy and the server ISO all use it" | without the server ISO |
| `infrastructure/Dockerfile:81` | "This mirrors iso/scripts/build-payload.sh so both pipelines strip identically." | the sentence goes |
| `apps/core/src/shared/components/switcher/AltTabSwitcher.tsx:53, :60` | the shortcut note "The host OS or browser may intercept this outside the kiosk", shown to people | "The host OS or browser may intercept this" |
| `apps/backend/src/db/db.service.ts:240`, `apps/backend/src/modules/backup/backup.service.ts:118`, `apps/backend/src/modules/logs/log.service.ts:49`, `apps/core/src/modules/settings/BackupSettings.tsx:44` | comments giving "on the kiosk ISO, with no host shell" as a reason | the reason without the kiosk: someone who reaches the OS only through a browser has no host shell |
| `packages/ui/src/lib/mapGetOrInsert.ts:18` | a comment: "an OS that ships its own kiosk browser and is meant to be reachable from any machine" | "an OS meant to be opened from any machine's browser" |

## Decisions

All settled. None is open.

- **`iso/` goes whole**, with the two ignore entries that exist only for it.
- **"Where it runs"** in `docs/getting-started.md` says, in two or three sentences: imbatranimOS is a server you run
  on an operating system you already have, in a container (Docker is the supported way today); you open it from a
  browser, on another device or on the same machine; the kiosk and the bootable ISO are gone (2026-12-15). It
  promises no native install.
- **Comments keep their argument.** Each comment above still explains why its feature lives inside the OS; only the
  kiosk example changes. Code doesn't change.
- **The kit's comment changes, its version doesn't.** `packages/ui` is vendored by imbatranim-apps, but a comment is
  not part of the contract, so `SHARED_KIT_VERSION` stays.
- **The corpus keeps its history.** `decisions-iso-era.md`, dated log entries and done briefs stay as they are. A
  wiki line that describes `iso/` as present today is reworded.

## Files you OWN

- `iso/` (deleted)
- The files and lines in the table
- Wiki lines that describe `iso/` or the ISO as current (`git grep -n -i "iso/\|kiosk" corpus/wiki`, skipping dated
  history), `corpus/wiki/status.md`, `corpus/log.md`

## Files you must NOT touch

- Every other line of the files in the table, and any code
- `decisions-iso-era.md`, done briefs, past log entries

## What to do

1. `git rm -r iso` and the table's edits.
2. Run the Context's grep again: it finds nothing outside `corpus/`.
3. `npm run check`.
4. `npm run version:bump -- --stage` before the commit.

## Acceptance

- `iso/` is gone, and the Context's grep (without the `':!iso'` part) finds nothing.
- `npm run check` exits 0 with the same test count as before.
- The outcome names the owner step: `node cli.ts imbatranim-os server`, since the shortcut note is in the desktop. It can
  wait for the next deploy of this stack.
- `bash corpus/lint.sh` is clean.

## Outcome (2026-12-15)

Built in ab9594c9 (1.639.0). Ready for deploy.

- `git rm -r iso` (14 files) and every row of the table: the two ignore entries and the `.prettierignore` comment,
  `CLAUDE.md`, the README's layout row, `docs/README.md`, `docs/getting-started.md` (the sign-in line and a new
  "Where it runs" section), `docs/backup.md`, `infrastructure/README.md`, the Dockerfile sentence, the Alt+Tab note
  (`AltTabSwitcher.tsx`, both lines), the four "no host shell" comments and the kit's comment (`SHARED_KIT_VERSION`
  unchanged). No code changed.
- **Corpus, beyond the table:** `corpus/routing.md` still listed `iso/` in its "skip" columns and had an "ISO / kiosk"
  row (removed), and `status.md`'s dependency line said the kiosk ISO was unsupported (now: gone). Dated history
  (`decisions-iso-era.md`, the old status and build records, past log entries) is as it was.
- **The grep** (the Context's, without `':!iso'`) finds one line outside `corpus/`: the new "Where it runs" sentence
  in `docs/getting-started.md`, which the brief's decisions ask to say "the kiosk and the bootable ISO are gone".
- **Tests:** the same count as before (this brief changes no test). The shared gate's counts are in Brief 175's
  outcome.
- **Owner step:** from the vps-deploy checkout, `node cli.ts imbatranim-os server` (the shortcut note is in the
  desktop), once for 172, 174 and 175 together (and 173 when it lands).

