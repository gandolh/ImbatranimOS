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
