---
name: verify-app-installs
description: Model-checks installing and removing a Marketplace app, so that an accepted install ends as the app or as a failure in the list, and an uninstalled app stays gone with its server stopped. Use before and after a change to MarketplaceService's install, installFromUrl, enqueue, build, uninstall, dismissFailure, removeBuilds, serverSpec, failCutOffInstalls or sweepStaleBuilds, to MarketplaceServers' acquire or stop, to MarketplaceUrlApps' check or install, or to PendingInspections.
---

# Verify app installs

One TLA+ model of one app: two installs, two uninstalls, one check of its URL, its server, and up to two restarts of the
backend. TLC, a model checker, tries them in every order. One step is what runs between two `await`s, so
anything else can come in after it.

| Rule in `Installs.tla` | The harm when it breaks |
|---|---|
| `InstallIsSeen`: an accepted install ends as the installed app or as a failure in the list | The person waits for an app that never comes, and nothing says so |
| `GoneStaysGone`: after "uninstalled" the app has no row and no build until somebody installs it again | An app that was removed is back |
| `GoneStopsServer`: after "uninstalled" its server doesn't run | A program of a removed app runs on, from files that are deleted |
| `RowHasFiles`: an installed app has the folder its row names | The desktop shows an app that can't open |
| `OneAtATime`: one build or URL check runs at a time | Two builds take twice the memory, and the machine runs out |
| `CloneStays`: the clone of an accepted install stays until its build has ended | The install fails for no reason of its own |

## What it says

Every rule holds for the code as it is, over two restarts (`Installs.today.cfg`). An app that is being installed can't be
uninstalled, and one that is being uninstalled takes no install and starts no server. An accepted install is in the
database until the app has its row or is uninstalled, so a restart leaves a failure in the list. Install on that failure is
an install like any other, from a URL too: it is accepted under the same rules and builds a folder of its own. The clone
that an accepted install builds stays until the app's row names it or the build has failed. The person can dismiss the
failure of an installed app: it is forgotten, over a restart too, and nothing else changes.

Nine configs each take a rule of the code away. All but the first two and the last are paths the code had until 2026-12-27:

| Config | Without this | Breaks |
|---|---|---|
| `Installs.no-queue.cfg` | builds and URL checks taking turns | `OneAtATime` |
| `Installs.no-refusal.cfg` | the refusal of an uninstall while the app is being installed | `GoneStaysGone` |
| `Installs.no-kept-install.cfg` | the row in `marketplace_installs`. The backend restarts during an install, and `jobs` was in memory | `InstallIsSeen` |
| `Installs.no-uninstall-mark.cfg` | the map `uninstalling`. An uninstall waits for the app's server to end. An install is accepted. The uninstall goes on and deletes the new install's job. The build fails, and the list shows nothing | `InstallIsSeen` |
| `Installs.no-uninstall-mark-files.cfg` | the same. The uninstall removes the folder of the build, which then writes its row | `RowHasFiles` |
| `Installs.no-uninstall-mark-comes-back.cfg` | the same. With the job gone, a second install is accepted, and the end of the first deletes the second one's job. So the next uninstall is not refused, answers, and the second install brings the app back | `GoneStaysGone` |
| `Installs.no-uninstall-mark-server.cfg` | the same map. A window in another tab asks for the server while the uninstall waits for the old one to end, and a new one starts. The uninstall ends and leaves it | `GoneStopsServer` |
| `Installs.no-kept-clone.cfg` | the set `acceptedClones`. Two checks of one app wait for an answer. The first is installed, and the second is accepted when its row is written. The clean-up of the first removes the clone of the second | `CloneStays` |
| `Installs.no-dismiss-refusal.cfg` | the refusal of a Dismiss while an install of the app waits or runs. The page still shows an older failure, and an update is accepted. Dismiss forgets the update's job, the build fails, and the list shows nothing | `InstallIsSeen` |

`marketplace.replay.spec.ts` has each path on the real code.

What it leaves out: two apps at once, which share only the queue. The app's data, tokens and recents. A server that
crashes or that nobody needs any more. A check that expires, which counts as cancelled. The steps inside a build: they
are one step that needs the folder, and one that fails. The model lets any app be installed both from the catalog and
from a URL, which is more than the code allows, so a new path has to be replayed.
An older version of the backend is left out too. It can install an app on the same database and leave the kept install of
that app there. `failCutOffInstalls` drops one that is older than the app's row. In the model that is never so.

## Run it

```sh
node vendor/house-style/bin/check-models.mjs run verify-app-installs
npx jest marketplace
```

The first needs Java 11 or later and takes seconds. The second runs in the dev container, in `apps/backend`.

## When you change the code

1. Change the model in the same way. The comment over each action names its function, and one action is what runs between
   two `await`s. A new `await` splits an action in two.
2. Run both commands. Read a broken rule's path with `/statechart`, then find each of its steps in the code. If a step
   can't happen there, the model is wrong. If every step can, it is a bug, and a test in `marketplace.replay.spec.ts`
   shows it.
3. A fix turns an `it.failing` red. Make it a plain `it`, set the constant in every `Installs.today*.cfg` to `TRUE`, and
   write the new result into `model.json`. Keep one config with `FALSE` under a name of its own, for the rule that the
   fix added.
4. `check-models.mjs sync verify-app-installs` records the files' contents in `model.json`, once every run gives its
   recorded result. Run it only after the steps before.

A change to the listing, to the served files, to how git or npm is called, or to a limit needs only step 4.
