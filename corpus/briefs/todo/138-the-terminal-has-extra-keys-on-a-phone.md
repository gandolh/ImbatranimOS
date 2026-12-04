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
