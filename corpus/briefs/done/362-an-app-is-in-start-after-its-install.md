# Brief 362: An app is in Start as soon as its install ends

**Depends on:** none

**Builder:** Opus: a follower for the whole tab, and windows that close without losing work.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

When Settings is closed during an install, the app doesn't appear in Start when the install is over. It appears when
the Marketplace is opened again or the page reloads. In the same way a tab doesn't notice that an app was uninstalled
in another tab. The desktop should follow both by itself.

From the todo `an-app-installed-while-settings-is-closed-isnt-in-start`. Seen on 2026-12-27 in a walk of the
production build. The word that an install is over isn't part of this brief.

`loadMarketplace` (`apps/core/src/shared/registry/marketplace.tsx:462`) reads the list of apps and puts the installed
ones into the registry, which Start and the desktop show. Two places call it: the page's start
(`apps/core/src/App.tsx:49`), and the Marketplace pane, which asks every two seconds while an install runs and its
window is on the screen (`apps/core/src/modules/settings/MarketplaceSettings.tsx:78-83`). With the pane closed nobody
asks.

A page that reloads closes the windows of apps that are gone (`closeGoneApps`,
`apps/core/src/shared/lib/leftDesktop.ts:62`, by the rule in `windowsOfGoneApps`, `marketplace.tsx:289`), once for
each page. A later list drops the app from the registry and leaves its window with "Unknown app"
(`apps/core/src/shared/components/window/WindowContainer.tsx:185`).

## Decisions

All settled. None is open.

- **A follower belongs to the tab,** as the download of an icon set does since brief 268
  (`apps/core/src/modules/settings/iconDownload.ts`). Any list that was read decides, whoever asked for it. If an
  install waits or runs in it, the next look is two seconds later. If none does, the looking ends. So it also starts
  when the page's first list has a running install.
- **Only the follower asks on a clock.** The pane shows the same list, under the same key `["marketplace"]` of the
  desktop's one `queryClient`, and its own interval goes. The pane still asks once when it opens.
- **It goes on while Settings is minimised.** Rule 32 of `corpus/wiki/ui-conventions.md` rests a poll that feeds only
  its own window. This one feeds Start.
- **After Install the list is read even when the pane has closed meanwhile.** Today `refresh`
  (`MarketplaceSettings.tsx:142`) asks only for a pane that is there.
- **It rests under the cover screen** (`isShellSuspended`) and goes on after it. A list that can't be read is asked
  for again at the next look, so a lost connection doesn't end the looking.
- **The list is read again when the tab is shown** (`visibilitychange`), as the desktop's folder is
  (`apps/core/src/shared/components/desktop/useDesktopFolder.ts:30`). That is how the tab learns of an uninstall, or
  of an install, in another tab. Not under the cover screen.
- **A later list closes the windows of apps that are gone too,** by `windowsOfGoneApps`, with `remember: false`, and
  before the app leaves the registry. The function skips every app that is registered, so it is asked with the ids
  that the registry will have after this list.
- **An app stays in the registry as long as one of its windows is open.** A window with unsaved work asks its question
  first, and it can only ask while the app is there. When its last window has closed, the app goes. So "Unknown app"
  no longer comes over a program that somebody uses, also when a damaged catalog file made the list unsure.
- **The rule "once for each page" of brief 323 ends here.** It was enough while nothing read the list later. The test
  that says it (`apps/core/src/shared/lib/leftDesktop.test.ts:375`) says the new rule now.
- **No word, button or row is new,** and no stored value changes.

## Files you OWN

- `apps/core/src/shared/registry/followInstalls.ts` (new) with a test beside it
- `apps/core/src/shared/registry/marketplace.tsx`, `apps/core/src/shared/registry/marketplace.test.tsx`
- `apps/core/src/App.tsx`: the first list
- `apps/core/src/modules/settings/MarketplaceSettings.tsx`: the query and `refresh`, with
  `apps/core/src/modules/settings/MarketplaceSettings.test.tsx`
- `apps/core/src/modules/settings/hiddenPolls.test.tsx`: the Marketplace's test
- `apps/core/src/shared/lib/leftDesktop.ts`, `apps/core/src/shared/lib/leftDesktop.test.ts`

## Files you must NOT touch

- `apps/backend/`, `packages/ui/`, `apps/core/src/modules/settings/iconDownload.ts`,
  `apps/core/src/modules/settings/InstallFromUrl.tsx`, `apps/core/src/shared/lib/startup.ts`,
  `apps/core/src/shared/store/windowStore.ts`

## What to do

1. Read the skill `verify-app-installs`. Its model covers four files of the server, and what a page reads there
   changes nothing in them. None changes here, so the model and its record stay as they are. If a file of the server
   turns out to need a change, stop and say so.
2. Write the tests first and see them fail:
   - Install is pressed, the pane is unmounted, the list says building, building, installed. The registry has the app,
     and no request comes after that.
   - The pane is unmounted before the server has answered the press. The same end.
   - The page's first list has a running install and no pane was ever open. The same end.
   - A list that fails in between is asked for again. Under the cover screen none is asked for, and after it the
     looking goes on.
   - With the pane open there is one request every two seconds, not two.
   - The tab is shown again and the list has no such app: its window closes, Start loses it, and "Unknown app" is
     never drawn. The app's remembered place stays as it was.
   - The same with a window that asks about unsaved work: the question is there, Cancel leaves the app running, and
     closing the window later takes the app out of the registry.
   - The same with a line under `problems` that could be about the app: the window stays and the app in it too.
3. The follower, then the pane's query on it.
4. The windows of gone apps at a later list, and the app that stays while it has a window.

## Acceptance

- The tests of step 2 pass. In `hiddenPolls.test.tsx` the Marketplace's test says the new rule, and the other tests
  there pass unchanged.
- In the built desktop: Install on a catalog app, Settings closed. When the install is over the app is in Start within
  about two seconds, without another press. The network panel shows no request for the list after that.
- With two tabs: an app is open in the second one and is uninstalled in the first. When the second tab is shown, its
  window closes and Start no longer has it.
- `node vendor/house-style/bin/check-models.mjs` is clean without a `sync`.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

- **Built as written.** `followInstalls.ts` holds the clock, and every reading of the list goes through it: the page's
  first, the pane's, the one after a press and the one when the tab is shown. `leftDesktop.ts` closes the windows of gone
  apps at any list, before the registry follows it. `marketplace.tsx` keeps an app while one of its windows is open.
- **Lists that answer out of order.** One that a newer list has overtaken changes nothing. Before, it would have taken an
  app out of Start again, and with this brief closed its window. A list from before a press can't end the looking either.
- **A window is asked once.** After Cancel the next lists leave it alone, or an install elsewhere would bring the question
  back every two seconds. When the app is installed and uninstalled once more, it asks again.
- **More than the brief says, for unsaved work.** Each change in the registry used to give every installed app a new
  component, and React then starts its open windows afresh, without their work. A tab that follows by itself would do
  that behind the person's back. Now an app whose build is the same keeps its component. An app that got a new build keeps
  the old one while a window of it holds unsaved work; the others start afresh, as before.
- **Also:** a list that can't be read is asked for again whoever asked for it, the page's first one too, and the pane goes
  on saying "No reply from the server" between two tries. The list is read in a browser that calls itself offline as well,
  because the server may be on the same machine.
- **Tests:** 21 of the new and changed ones fail on the old code. Then 20 rules were broken once, one after the other, and a
  test saw each. `leftDesktop.test.ts` and the Marketplace's test in `hiddenPolls.test.tsx` say the new
  rules. The pane's tests read through the desktop's own client now, as the page does.
- **Walked** at 1280x800 in Chrome on the built desktop and backend, run natively as an ordinary user, with two small kit
  apps from a local repository. Settings closed during an install: the app was in Start 1.4 s after the server had it, and
  no request for the list came in the next 20 s. Two tabs: the window closed and the app left Start with one request when
  the second tab was shown, and the kept places didn't change. With unsaved work: the question, Cancel, two more lists
  without a question, and the app gone with its last window. An update and a damaged catalog file left unsaved work where
  it was, and the old build could still save. Five seconds of lost answers during an install didn't end the looking.
  "Unknown app" was never drawn. The walk sent the event of a shown tab itself, because the browser it drives calls every
  tab visible.
- **Save can't work after an uninstall.** The server gives an app that isn't installed no identity (403), so Save in the
  question fails, the window stays, and the text can only be copied out. The server is outside this brief.
- **Not checked here:** the image, a phone, and a real change of tabs. After the deploy, run the second and third points of
  Acceptance once by hand.
- `check-models.mjs` is clean without a `sync`: no file of the server changed.
- **Checks run:** all tests of `apps/core` (1,597), `npm run check:fast`, Prettier on the changed files,
  `npm run check:conventions` and `corpus/lint.sh`. The full gate was the controller's.
- Deploy step: `server`, the owner's.
