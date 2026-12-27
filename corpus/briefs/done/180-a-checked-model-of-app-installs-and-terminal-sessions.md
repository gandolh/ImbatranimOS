# Brief 180: a checked model of app installs and terminal sessions, and charts of the main flows

**Depends on:** my-personal-skills task 79 (house-style 1.11.0 and plugin 0.98.0).

**Builder:** Opus: it reads code where the order of steps matters, writes a model of it and judges what a broken rule
costs.

**Before you start:** run `brief-board guide`.

Filed 2026-12-22 by my-personal-skills after reading this repo's code (its wiki page `state-machines-2026-12-22.md`).
Nothing was run here.

## Context

Two parts of the backend that run for longer than one request. An app from the Marketplace is fetched and built in the
background, one at a time, for minutes. A terminal's shell keeps running for 30 seconds after its tab goes away, so a
reload finds it again. In both, a second request can arrive in the middle.

The tests run this code in one order. A model runs it in every order: `create-formal-verification-skill` describes the
steps in TLA+, a small language for this, and its checker, TLC, tries each order and prints the shortest path that
breaks a rule. `statechart` draws a user flow as a checked Mermaid chart. Both come with the personal-skills plugin.
The rules for using them are one page, the house-style skill's `references/state-machines.md`. Read it first.

## Decisions

All settled. None is open.

- **One skill per subsystem:** `verify-app-installs` and `verify-terminal-sessions`, in `.claude/skills/`.
- **"Suspected" means read, not run.** It is a bug once TLC finds the path and a test replays it on the real code. One
  that doesn't happen is written down too, with the reason.
- **A rule that holds is a result.** The model stays, with a second config that breaks the rule, so that a later
  change to the code is checked against it.
- **No product code changes.** Each bug gets its own brief with the path, the harm and a fix the model has already
  passed. Its replay is a test that is expected to fail, so `npm run check` stays green until the fix is in.
- **TLC stays out of `npm run check`,** because it needs Java. `check-models.mjs` goes in: it fails when code changes
  under a model.

## `verify-app-installs`: installing and removing an app

**What can happen at the same time.** An install while an uninstall of the same app waits for its server to stop. Two
installs. A URL check in the same queue. A restart of the backend in the middle of a build.

**The rules it must keep**

1. An install that was accepted ends as an installed app or as a failure the person can see.
2. After "uninstalled" the app is gone, and it stays gone until somebody installs it again.
3. An installed app always has the files its row points at.
4. One build runs at a time.

**Read first**

- `apps/backend/src/modules/marketplace/marketplace.service.ts`: `install`, `installFromUrl`, `enqueue`, `build`,
  `uninstall`, `isInstalling`, `removeBuilds`, `sweepStaleBuilds`
- `apps/backend/src/modules/app-identity/installed-apps.ts`: `whileLeaving`

**Suspected**

1. `uninstall` is refused while the app is being installed. `install` is not refused while an uninstall is under way:
   it only looks at `isInstalling`. The uninstall then goes on, deletes the new job from `jobs` and removes the folder
   the build is writing. The install fails where nobody sees it, or ends with a row whose files are gone.

**Where a replay gets in.** The service has no spec of its own yet; `prebuilt.spec.ts` and `recorded-build.spec.ts`
show how the module is tested without git and npm. `settled()` waits for the queue. Hold the uninstall with a stand-in
for `servers.stop`.

## `verify-terminal-sessions`: terminal sessions

**What can happen at the same time.** A reload, a dropped network and a second tab with the same shell. The 30-second
timer. A sign-out from another device. A shell that ends by itself.

**The rules it must keep**

1. A shell with something running in it is not ended while its tab can still come back.
2. Two tabs never hold one shell.
3. A shell whose tab closed on purpose, or stayed away for 30 seconds, ends.
4. When a sign-in ends, its shells end.

**Read first**

- `apps/backend/src/modules/pty/pty-session.ts`: `attach`, `detach`, `probe`, `closeMeant`
- `apps/backend/src/modules/pty/pty.gateway.ts`: the upgrade, `resume`, the sweep that looks for ended sign-ins
- `corpus/wiki/decisions-terminal.md` (2026-11-20): what was settled

**Suspected**

None. `pty-session.ts` reads well, and `pty.gateway.ts` was only looked through. The model is worth it because a
mistake here ends a program somebody was running.

**Where a replay gets in.** `pty-session.spec.ts` and `pty.gateway.spec.ts` have a stand-in for the socket and the
shell.

## The user flows

`docs/user-flows.md`, one chart for each, 20 arrows or fewer, in the words on the screen. Under each chart: what it
leaves out, and the commit it was read from.

| Flow | Chart these too |
|---|---|
| Sign in and get the desktop | A wrong password, a session that ended |
| Reload the page with a terminal open | 30 seconds later, a second tab |
| Install an app and remove it | A build that fails, keeping or removing its data |
| Open a file, change it, save it | Changed on disk meanwhile |
| Make a backup and restore it | A restore that can't finish |

## Files you OWN

- `.claude/skills/verify-app-installs/`
- `.claude/skills/verify-terminal-sessions/`
- The replay: `apps/backend/src/modules/marketplace/marketplace.replay.spec.ts`, with Jest's `test.failing`
- The replay: `apps/backend/src/modules/pty/pty.replay.spec.ts`, only if a rule breaks
- `docs/user-flows.md`, and its row in `docs/README.md`
- `vendor/house-style/` (the sync writes it) and `check:conventions` in `package.json`
- `corpus/`

## Files you must NOT touch

- Product code, and the tests that are there already
- The guest-facing parts of the terminal and the Marketplace: no route, limit or timeout changes

## What to do

1. `npm run house-style:sync -- house-style-v1.11.0`, then `npm run check:conventions`. A new finding sits on a line
   with an apostrophe in its text and was always there: fix it in a commit of its own, the one change to product code
   this brief allows. If the tag doesn't exist, stop and tell the owner.
2. Read the files above, then write each skill by `create-formal-verification-skill`. Each step of the model has the
   name of its function. `<Model>.today.cfg` is the code as it is.
3. Write `model.json`: the files the model covers, and for each config `holds` or the rule it breaks. For a rule that
   holds today, add a config that breaks it. `node vendor/house-style/bin/check-models.mjs run` tells whether TLC
   agrees.
4. Replay each path on the real code, in the file named above.
5. For each bug: put the fix in the model, run it again, and file a brief in `corpus/briefs/todo/`.
6. `node vendor/house-style/bin/check-models.mjs sync <skill>`, then add
   `&& node vendor/house-style/bin/check-models.mjs` to the end of `check:conventions`.
7. Draw the flows by the `statechart` skill's `SKILL.md`.
8. In the wiki: a line in `status.md`, and in the page that describes this code what the model says about it.

- Every commit takes `npm run version:bump -- --stage` first.
- The backend's tests run on Jest, where the expected failure is `test.failing`.

## Acceptance

- `npm run check` passes.
- `node vendor/house-style/bin/check-models.mjs run` gives the recorded result for every config, and at least one
  config of each skill breaks a rule.
- Every suspicion above has an answer: a replay and a brief, or the reason it can't happen.
- With one line changed in a covered file, `check-models.mjs` fails. Undo the line.
- `git diff` shows no change to product code outside step 1.
- Every chart in `docs/user-flows.md` shows on GitHub.

## Owner steps

- Before: merge my-personal-skills' branch, push the tag `house-style-v1.11.0`, update the plugin to 0.98.0.
- Before: Java 11 or later on the machine that builds this (`java -version`). TLC downloads itself.
- After: read what broke, if anything did, and say which fix goes first.

## Outcome (2026-12-27)

Built. Two checked models with their skills, a test for each path they found, five charts of the main flows, and `check-models.mjs` at the end of
`check:conventions`. No product code changed in this brief, so it has nothing to deploy. The fixes are in briefs of their own, all built the same day.

- **App installs** ([verify-app-installs](../../../.claude/skills/verify-app-installs/SKILL.md)). One build at a time held, and the other rules broke.
  The suspicion was right, and it had more ends than this brief thought: a failure nobody sees, a row without files, an app that comes back, and a
  server that runs on ([289](289-an-app-being-uninstalled-takes-no-install.md)). A restart lost an install without a word
  ([290](290-an-install-that-a-restart-cut-off-says-so.md)). One path is still open:
  [a second check's clone goes with the first install](../../todos/a-second-checks-clone-goes-with-the-first-install.md).
- **Terminal sessions** ([verify-terminal-sessions](../../../.claude/skills/verify-terminal-sessions/SKILL.md)). The keep time, one tab for a shell and
  the sweep for ended sign-ins held. The 2 seconds of the ping did not: two tabs that asked at once cut off the one that answered
  ([291](291-two-tabs-that-ask-for-one-shell-both-get-an-answer.md)), and what a page said while it waited was lost
  ([292](292-what-a-page-says-while-it-waits-for-its-shell-counts.md)). Every rule holds now.
- **A rule was added on the last day:** a tab gets the shell only on a sign-in that was looked at after its last wait. The model found that the gateway
  looked once, before the waits. Both gateways look again since [216](216-a-desktop-keeps-running-when-its-tab-goes.md), and the model has the two
  looks and a config without each.
- **Each path was a test that was expected to fail,** nine from the models and one for what is typed during the ping. Nine are plain tests now, and the
  open one still is `it.failing`.
- **What changed since the brief was written,** by [216](216-a-desktop-keeps-running-when-its-tab-goes.md):
  - Rules 1 and 3: the 30 seconds are `DESKTOP_KEEP_HOURS`, 24 hours unless set. A log off, a full server, a password change and a restore end a
    shell too, and are meant to.
  - Rule 4 was "when a sign-in ends, its shells end". Now its sockets close, and the shell waits for the next sign-in.
- **The house style was at 1.11.2 already,** so step 1 had nothing to sync, and `check-base-ui` had no finding.
- **ESLint knows `it.failing`** in `*.replay.spec.ts`. Its rule about an `expect` outside a test knew Vitest's `it.fails` alone.

The three models on the final code, each run on 2026-12-27 after its changed files were read:

| Model | Configs | On the code as it is | Changed in its files since round 1 |
|---|---|---|---|
| `verify-app-installs` | 10 as recorded | every rule but `CloneStays` | 289 and 290, which changed the model with the code |
| `verify-restore` | 10 as recorded | every rule | two steps in `migrate()`, and the copy for a backup leaves the desktops' windows out. No change on the disk in a restore or a start, so none in the model |
| `verify-terminal-sessions` | 11 as recorded | every rule | the second look at the sign-in, 291 and 292, all three in the model. The listeners of 217 don't touch a shell |

| Acceptance | Evidence |
|---|---|
| `npm run check` passes | Not run here: once for the whole batch, on the merged main |
| `check-models.mjs run` gives the recorded result for every config, and a config of each skill breaks a rule | 31 of 31. Eight, seven and ten configs break one |
| Every suspicion has an answer | One, right: a replay and brief 289 |
| With one line changed in a covered file, `check-models.mjs` fails | A line added to `pty-session.ts`: exit 1. Undone: exit 0 |
| No change to product code outside step 1 | None in the commit of round 1 (`2bfaaf68`) |
| Every chart in `docs/user-flows.md` shows on GitHub | Not run: the page has to be pushed first. All five were drawn with Mermaid 11, in light and dark, and looked at |

The Terminal's chart was read again after [217](217-the-next-tab-continues-your-desktop.md): a new tab goes on with the desktop that was left last, its
Terminals too. The screens of the other four did not change since they were read. What a restart does to an install is under its chart, by 290.
