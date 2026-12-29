# Brief 371: An app's name can be read in the Marketplace on a phone

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** none. Not beside 362 or 368, which change the same file.

**Builder:** Sonnet: the layout of one row under 600 px, with captures.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

On a phone the row of an installed app in the Marketplace is squeezed. Its buttons stand beside the name and take most
of the width, so an app from a URL shows two letters of its name. The buttons will go under the text, as they do
already for an install that failed.

From the todo `what-the-drawings-of-27-december-found-beside`. Seen on 2026-12-27 at 390 px.

- The buttons go under the text only when an install failed
  (`apps/core/src/modules/settings/MarketplaceSettings.tsx:336` and `:369`, from brief 326).
- An installed app from a URL has up to four: Open, Check for update, Log and Uninstall. A catalog app with an update
  has Open, Update, Log and Uninstall.
- The name shares its line with "From a URL" and the badge, and the whole line is cut (line 341).

## Decisions

All settled. None is open.

- **Under 600 px a row with two buttons or more has them under the text,** in the place and with the spacing that a
  failed row has.
- **A row with one button keeps it beside the name:** Install on an app that isn't there, or Log while an update is
  being built. There is room, and the list stays short.
- **Under 600 px the name's line may wrap,** so that a badge goes to a second line and the name stays whole.
- **The row of an app that this system no longer runs** has one button, which stays beside the name. The name's line
  may wrap there too.
- **From 600 px up nothing changes.**
- **No word, button or order changes.**

## Files you OWN

- `apps/core/src/modules/settings/MarketplaceSettings.tsx`: the rows' classes
- `apps/core/src/modules/settings/MarketplaceSettings.test.tsx`

## Files you must NOT touch

- `apps/core/src/modules/settings/InstallFromUrl.tsx`, `packages/ui/`, `apps/backend/`

## What to do

1. Wait for the yes to the drawing.
2. Capture every kind of row at 390, 360 and 1280 px before the change.
3. Write the test that a row with several buttons has them under its text on a phone and that a row with one doesn't,
   and see it fail. The tests' page has no layout, so it goes by the classes.
4. The classes, then the captures again.

## Acceptance

- In the dev container at 390x844 and at 360 px, the whole name of a made-up app from a URL, "Tiny Notes", can be
  read, with "From a URL" and its badge. Each button is a finger high and can be pressed.
- A name of 60 letters wraps and pushes no button off the screen.
- At 1280x800 every row is the same before and after.
- Captures beside the approved pictures, light and dark. The outcome names every difference.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## The drawing

The Marketplace in Settings at 390x844, light and dark, today beside the proposal. One picture at 1280x800 shows that
nothing changes there. Made-up apps, one row of each kind:

- an app from a URL that is installed, "Tiny Notes", once with "Verified" and once with "Trusted by you", with Open,
  Check for update, Log and Uninstall
- a catalog app with an update, with Open, Update, Log and Uninstall
- a group with its apps under it, "Games", with Log and Uninstall
- an app that isn't installed, with Install beside its name
- an app that is being installed for the first time, "Building…", which has no button, and one that is being updated,
  with Log
- an app that this system no longer runs, with Uninstall
- a failed one, which has this layout today
