---
name: verify-terminal-sessions
description: Model-checks who holds a Terminal's shell and what ends it, so that a tab that answers keeps its shell, two tabs never share one, a shell whose window was closed ends, and a tab gets one only while its sign-in is valid. Use before and after a change to PtySession's attach, hear, gaveUp, release, probe, bind, onSocketGone or dispose, to PtyGateway's upgrade handler, onConnection, resume, endClosed, forget, endShell or sweepRevoked, or to DesktopSessions' shown, left, gone or end.
---

# Verify terminal sessions

One TLA+ model of one shell and the three sockets that ask for it: the tab that started it, the same tab after a
reload or on another network, and a second tab. The keep time, the sweep that looks for ended sign-ins, a log off, a
shell that ends by itself, and a window that was closed without a connection can come at any moment. TLC, a model checker,
tries every order.

| Rule in `Shells.tla` | The harm when it breaks |
|---|---|
| `RunningStays`: a shell that a tab shows is not ended because its time is up | A program that somebody uses is killed |
| `OneTab`: two sockets never show one shell | Two tabs type into one program |
| `ClosedEnds`: a shell whose window was closed ends, at the latest when its page has a connection to say so | Its program runs on for a day, and nobody knows |
| `SignedOutLoses`: the sweep takes the shell from the socket whose sign-in it found ended | A tab that was signed out still shows the shell |
| `OnlySignedIn`: a tab gets the shell only on a sign-in that was looked at after its last wait | A tab that is signed out shows the shell |
| `AnsweringKeeps`: a tab that answers and is signed in keeps its shell | A Terminal that somebody uses is cut off |
| `AskerIsAnswered`: whoever asks for the shell gets it, or is told that another tab has it or that its sign-in has ended | An empty Terminal that takes no keys |

A shell also ends when its own tab says so, when it exits, when its desktop is logged off or makes way on a full server,
and when nobody came back within `DESKTOP_KEEP_HOURS`. Those are meant.

## What it says

Every rule holds for the code as it is (`Shells.today.cfg`). A tab that asks for a shell can wait twice: for its start
folder to be looked up, and up to 2 seconds for the ping of the socket that has the shell. After each wait the server
looks at the tab's sign-in again, before anything else. Two tabs that ask for one shell wait for the same ping, and what a
page sends while it waits is kept until the shell is its own. A page that closed its window without a connection says so
later, by a request. The server pings a socket that shows the shell first, and a tab that answers keeps it.

Twelve configs each take one rule of the code away. The first six are paths the code had until 2026-12-27:

| Config | Without this | Breaks |
|---|---|---|
| `Shells.no-shared-ping.cfg` | the one ping for all who ask. A tab shows the shell, and two more ask for it, each with a ping of its own. The tab answers. That settles the second ping alone. The first one's timer still runs, and drops the tab that answered | `AnsweringKeeps` |
| `Shells.no-shared-ping-asker.cfg` | the same. The first one that asked never gets an answer | `AskerIsAnswered` |
| `Shells.close-in-the-wait.cfg` | what a page says while it waits. A tab's old connection hangs, and it asks for its shell on a new one. The person closes the window while the server waits for the ping. Nobody listens to the new socket yet, so the shell waits for a tab | `ClosedEnds` |
| `Shells.closed-offline.cfg` | the later word of a page. The person closes the window while the connection is down. The page has nobody to tell, and the shell waits for a tab | `ClosedEnds` |
| `Shells.no-look-after-ping.cfg` | the look at the sign-in after the ping. It was looked at when the tab came, and ends while the tab waits | `OnlySignedIn` |
| `Shells.no-look-after-folder.cfg` | the look after the start folder. The same, in that wait | `OnlySignedIn` |
| `Shells.close-not-noted.cfg` | the `close` frame being kept until its socket ends | `ClosedEnds` |
| `Shells.two-holders.cfg` | the look whether a socket holds the shell already | `OneTab` |
| `Shells.clock-goes-on.cfg` | the keep time stopping when a tab is back | `RunningStays` |
| `Shells.no-release.cfg` | the sweep taking the shell from a socket | `SignedOutLoses` |
| `Shells.any-cookie.cfg` | the sweep looking whether the shell still has the sign-in it asked about | `AnsweringKeeps` |
| `Shells.no-ping-before-late-end.cfg` | the ping before a shell is ended by a page's later word. A second tab has the shell by then, and loses it | `AnsweringKeeps` |

`pty.replay.spec.ts` has the ping's paths on the real gateway, what is typed while a page waits, and the later word. The tests (q), (r)
and (s) in `pty.gateway.spec.ts` have the two looks at the sign-in.

What it leaves out: a password change and a restore. The Linux windows of a desktop, which share `DesktopSessions`:
`WaylandGateway` looks at the sign-in after its waits too, and has tests of its own. A shell that no tab can come back to,
because its socket gave no names. The output and what is typed. A tab that answers the ping after more than 2 seconds:
the code takes it for gone, and so does the model. The two tabs of one desktop have the same names, so the server can't
tell a duplicated tab from the tab itself.

## Run it

```sh
node vendor/house-style/bin/check-models.mjs run verify-terminal-sessions
npx jest modules/pty modules/desktop-sessions
```

The first needs Java 11 or later and takes under a minute. The second runs in the dev container, in `apps/backend`.

## When you change the code

1. Change the model in the same way. The comment over each action names its function, and one action is what runs between
   two `await`s, timers or messages.
2. Run both commands. Read a broken rule's path with `/statechart`, then find each of its steps in the code. If a step
   can't happen there, the model is wrong. If every step can, it is a bug, and a test in `pty.replay.spec.ts` shows it.
3. A path that stays open for a while is an `it.failing` there, with a constant for the rule that the code lacks, `FALSE`
   in every `Shells.today*.cfg`. Its fix turns the test red. Make it a plain `it`, set the constant to `TRUE`, and write
   the new result into `model.json`. Keep one config with `FALSE` under a name of its own.
4. `check-models.mjs sync verify-terminal-sessions` records the files' contents in `model.json`, once every run gives its
   recorded result. Run it only after the steps before.

A change to backpressure, to the kept output, to the shell's environment or to the start folder needs only step 4.
