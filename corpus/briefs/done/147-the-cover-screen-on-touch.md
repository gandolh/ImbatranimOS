# Brief 147: The cover screen's buttons take a finger

**Depends on:** none.
**Before you start:** run `brief-board guide` ([CLAUDE.md](../../CLAUDE.md)).
**Builder:** Sonnet: two buttons on one screen.

Filed 2026-12-04 by brief 129's walk,
[research-phone-and-small-screens.md](../../wiki/research-phone-and-small-screens.md), fix S10 (rank 16 of 18). Shots
named `shots/…` are part 2's, in the scratch folder that page names; `os129-walk/shots/…` are part 1's. Neither is in
the repo, so take fresh ones.

## Context

On the cover screen (`apps/core/src/modules/auth/SessionScreens.tsx`) Uncover is a 32 px default button where
sign-in's Sign in is a 48 px primary one, and "Sign out instead" is a 16 px link, on every touch screen.

Shot: `shots/phone-390-dark/cover.png`.

## Decisions

None of them is open.

- **Uncover** is the same 48 px primary button Sign in is, at every width.
- **"Sign out instead"** is a 44 px row on a touch-only screen.

## Files you OWN

- `apps/core/src/modules/auth/SessionScreens.tsx` and its test.
- Corpus: [ui-conventions.md](../../wiki/ui-conventions.md), [status.md](../../wiki/status.md), [log.md](../../log.md).

## Files you must NOT touch

- Sign-in, which passes.
- `vendor/house-style/`, and any surface another brief from 129's list owns.

## Steps

1. A test for both sizes.
2. Build them.
3. Walk at 390x844, 768x1024 and 1280x800.

## Acceptance

- [ ] Uncover is 48 px everywhere, and "Sign out instead" 44 px on a touch-only screen.
- [ ] Before and after shots at 1280x800 in Apricot light and 390x844 in Apricot dark of the cover screen, read, in a
      scratch folder outside the repo; the outcome note names their paths.
- [ ] The tests for the changed code pass; `npm run check` exits 0; `bash corpus/lint.sh` passes.

## Owner steps

- `node cli.ts imbatranim-os server` from vps-deploy.

## Owner decisions

- Asked 2026-12-02 (owner): "take a look on responsiveness of the layout so that it can be used on mobile or small
  devices too". The fix is the controller's call from brief 129's walk.

## Outcome (2026-12-10, 1.566.0, ready for deploy)

Uncover is now `<Button variant="primary">` with sign-in's own `SUBMIT` classes, exported from `LocalScreens.tsx` so
the two buttons cannot drift apart (the export is the only change there; sign-in renders as before). "Log off instead"
(the link's label since the unslop pass; the brief says "Sign out instead") gains `touch:min-h-target`, a 44 px row on
a touch-only screen. One deviation: the brief says Sign in is 48 px "at every width", but Sign in is 44 px from 600 px
up and 48 px on a phone (`phone:h-[48px]`). Uncover follows Sign in, as the decision asks, so it is 44 px at 768 and
1280 and 48 px at 390, not 48 px everywhere.

The new `SessionScreens.test.tsx` (Uncover is primary, full width, 44 px with the phone's 48; Log off carries the touch
row) failed on the old screen, then passed. Walked in a cloud session (backend and Vite on the host): Uncover went
from 350x28 in the surface colour at 1280x800 and 308x44 at 390x844 to 350x44 and 308x48 in the primary colour, and
350x44 at 768x1024; Log off from 16 px to 44 px at 390 and 768, still 15 px at 1280 with a mouse. A tap on Uncover
dismisses the cover at every size. Checked in Apricot light, Apricot dark and Classic dark. Shots:
`/tmp/claude-0/s/062583162090/scratchpad/shots/147/before/` and `.../147/after/` (`cover__<viewport>__<look>.png`).
brief-board was not updated: it is not installed in this session. Owner step: `node cli.ts imbatranim-os server` from
vps-deploy.
