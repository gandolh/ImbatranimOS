# Brief 138: The Terminal has a row of extra keys on a touch screen

**Depends on:** none (137 changes the space above the keyboard; this row sits inside the window).
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Opus: key sequences into a real PTY through xterm, with sticky modifiers.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix A4 (rank 7 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

The Terminal (`apps/add-ons/repl-interpreter/src/Terminal.tsx`, xterm on a real PTY) fits a phone, but a
phone's keyboard has no Esc, Tab, Ctrl, Alt or arrow keys. Ctrl+C, Ctrl+D, tab completion, history and moving in a
line are out of reach by touch, and a right-click pastes (`onContextMenu`), which a finger cannot do on an iPhone.

Shot: `shots/phone-390-dark/app-terminal.png`.

## Decisions

None of them is open.

- **On a touch-only screen** a row of 44 px keys sits under the terminal, inside the window: Esc, Tab, Ctrl, Alt,
  the four arrows and Paste, as Termux's extra keys do. With a mouse there is no row.
- **Ctrl and Alt are sticky:** a tap arms one for the next key, typed or tapped, then it lets go; a second tap
  before that cancels it. An armed key shows as pressed.
- **The keys send what a keyboard would:** each goes through the same path as xterm's own input, so the PTY sees the
  usual sequences (`\x1b`, `\t`, `\x1b[A`, Ctrl+C as `\x03`).
- **Paste** reads the clipboard through the same path as today's right-click paste.
- **Focus:** tapping a key keeps the terminal focused, so the phone's keyboard stays up.

## Files you OWN

- `apps/add-ons/repl-interpreter/src/` (`Terminal.tsx`, a new extra-keys component) and their tests.
- Corpus: [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- The PTY gateway in the backend.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. Tests: each key writes its sequence; Ctrl armed then `c` writes `\x03`; the row renders only when touch-only.
2. Build the row.
3. Walk at 390x844 by touch: `sleep 30` then Ctrl and C stops it; `ls Doc` then Tab completes; the up arrow brings
   back the last command; Paste pastes. At 1280x800 with a mouse: no row.

## Acceptance

- [ ] Every walk step above works by touch alone at 390x844 and 768x1024.
- [ ] No row with a mouse; the terminal's size is unchanged there.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of the Terminal, read, in a
      scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-09, 1.543.0, local commit 52ec6d4f, ready for deploy)

`apps/add-ons/repl-interpreter/src/ExtraKeys.tsx` is the row: Esc, Tab, Ctrl, Alt, the four arrows and Paste, 44 px
tall, shown only on a touch-only screen (`hooks/useTouchOnly.ts`; the add-on can't import core's `useMedia`, so it is
a third copy of the query beside core's and the File Manager's). A tapped key goes in through xterm's `input()`, so it
takes the same `onData` path as typing; the arrows follow the program's application-cursor mode. Ctrl and Alt
(`hooks/useStickyModifiers.ts`, the byte table in `lib/extraKeys.ts`, checked against xterm's own keyboard map) arm for
the next key, typed or tapped, show pressed (the kit's `selected` Button), and change that key's bytes in `onData`
(Ctrl+C is `\x03`, Alt puts Esc first, a modified arrow is `ESC [ 1 ; m X`); bytes that are not one key (a terminal
reply, a paste, a word at once) pass untouched and leave them armed, and a paste lets go of them. The row cancels
pointerdown and mousedown, so a tap never moves the focus out of xterm's textarea. Paste calls the right-click paste.

Tests: nine new byte-table tests and eight new Terminal tests (each key's bytes, the application form, Ctrl then a
typed `c` is `\x03`, a second tap cancels, Alt with an arrow, a reply passes untouched, Paste, the focus) failed on
the old code and pass; "no row with a mouse" passes on both, by design. Walk by touch alone at 390x844 Apricot dark,
768x1024 Apricot light and 390x844 Classic dark (`os-briefs-2026-12-08/138/walk138.mjs`, final results and shots in
`os-briefs-2026-12-08/138/walk2/`; `138/walk/` predates the Paste icon and is superseded): `sleep 30` then Ctrl and
`c` stopped it (`^C`, `$?` 130), `ls Doc` then Tab completed to `ls Documents/`, the up arrow brought it back, Paste
pasted the clipboard, Alt then Left moved a word back, and the textarea kept the focus through every tap with no blur.
Before and after shots of the Terminal at 1280x800 Apricot light, 390x844 Apricot dark and 768x1024 Apricot light:
`os-briefs-2026-12-08/138/before/` and `os-briefs-2026-12-08/138/after/`. At 1280x800 (a mouse) there is no row and
xterm is 692x405 before and after.

Deviations: the keys are 41 px wide at 390 px (nine 44 px keys need 396 px), 44 px tall; Paste is a clipboard icon
named "Paste", since the word would not fit a 38 px key at 360 px. Not checked: a real on-screen keyboard (an Android
keyboard that composes a word sends it at the end of the word, so Ctrl then a letter typed there is worth one try on
the owner's phone) and an iPhone.
