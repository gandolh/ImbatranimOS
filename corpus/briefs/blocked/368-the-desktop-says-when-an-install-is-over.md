# Brief 368: The desktop says when an install is over

**Blocked by:** the owner's yes to its drawing on the design board

**Depends on:** 362. That brief makes the tab follow an install, and this one speaks from there.

**Builder:** Sonnet: one notification for each end of an install, and where a click on it goes.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

An install from the Marketplace can take minutes, and a person closes Settings meanwhile. Nothing tells them when it
is over, or that it failed. The desktop will say so with a notification.

From the todo `an-app-installed-while-settings-is-closed-isnt-in-start`. Seen on 2026-12-27 in a walk of the
production build. That the app appears in Start is 362.

- The Marketplace pane shows the state of an install in the app's row, "Building…" and then "Installed" or "Install
  failed: " with the reason (`apps/core/src/modules/settings/MarketplaceSettings.tsx:26`). Nothing else on the desktop
  does.
- A click on a notification opens the app that it names
  (`apps/core/src/shared/components/notifications/ToastHost.tsx:30-36`). Only a Linux app's has a click of its own
  (`apps/core/src/shared/store/notificationStore.ts:18`).
- Settings can be opened at one row of the Marketplace already: it takes the row's id with `marketplace`
  (`apps/core/src/modules/settings/Settings.tsx:60`).

## Decisions

All settled. None is open.

- **One notification at the end of each install,** of a catalog app, a group, an app from a URL, and of an update or a
  rebuild too. It is a toast and a row in the bell, as every notification is, and follows Do Not Disturb.
- **None while the person can see the end in the pane:** Settings' window is shown and a part of the Marketplace pane
  is in its view.
- **The tab says it that saw the install run.** A page that is opened after the end says nothing, because its first
  list only shows an app that is there.
- **An uninstall ends the matter:** when the app is gone and nothing failed, nothing is said.
- **A click opens Settings at the app's row,** in the toast and in the bell. The notification keeps the row's id as
  plain data, a second kind of `source` beside the Linux apps'. An older version that reads such a row opens Settings.
- **The icon is Settings' own,** as for the notices of a backup, because that is what the click opens.
- **A failed one stays on the screen until it is closed,** as every error does.
- **A long reason is cut after 160 letters with "…".** The row has the whole of it.
- **Under the cover screen nothing is said.** The follower rests there, so the word comes after it.

## Files you OWN

- `apps/core/src/shared/registry/installNotices.ts` (new) with a test beside it
- `apps/core/src/shared/registry/followInstalls.ts` (new), from 362: the one call
- `apps/core/src/shared/store/notificationStore.ts`: the second kind of `source`
- `apps/core/src/modules/settings/MarketplaceSettings.tsx`,
  `apps/core/src/modules/settings/MarketplaceSettings.test.tsx`: the pane says whether it is in view

## Files you must NOT touch

- `apps/backend/`, `packages/ui/`, `apps/core/src/shared/components/notifications/`,
  `apps/core/src/modules/linux-windows/`, `apps/core/src/modules/settings/Settings.tsx`

## What to do

1. Wait for the yes to the drawing. Its words win over the ones here.
2. Write the tests and see them fail. Each goes from one list to the next:
   - a running install, then the app installed: one notification, and none at the next list
   - a running one, then failed: the reason is in it, cut after 160 letters
   - an update, a group, and an app from a URL
   - the pane in view: none. Settings minimised, or its page scrolled away from the pane: one
   - a first list with an installed app, or with an old failure: none
   - the app uninstalled while its install ran: none
   - a click opens Settings with the row's id, from the toast and from the bell, also after a reload
3. The notices, the click and the pane's part.

## Acceptance

- The tests of step 2 pass.
- In the built desktop: Install on a catalog app, Settings closed. The toast comes within about two seconds of the
  end, and a click opens Settings at the row. The same with an install that fails, made with a stand-in catalog entry
  whose build ends with an error.
- Captures of the built desktop beside the approved pictures, at both sizes, light and dark. The outcome names every
  difference.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## The drawing

Today beside the proposal. Today is the same desktop without any word. At 1280x800 and 390x844, light and dark, with
made-up apps.

- **The toast of an install that ended,** over a desktop with Settings closed. Title "App installed", text "Tiny Notes
  is in Start."
- **The same for a group:** "Games: Minesweeper and Solitaire are in Start." With more than three apps: "Office: 5
  apps are in Start." For an app that isn't in Start, because it is turned off in Settings or a built-in one has its
  id, the text is its name alone.
- **The toast of an update:** title "App updated", text "Tiny Notes".
- **The toast of one that failed:** title "Install failed", text "Tiny Notes: " and the reason. Draw it once with a
  short reason, "npm run build ended with code 1", and once with one of 160 letters.
- **The bell** with one row of each of the three kinds.
- **After the click:** Settings with the app's row marked, as it is today for a link from Open With.
