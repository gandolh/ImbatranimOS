---
name: verify-terminal-sessions
description: Model-checks who holds a Terminal's shell and what ends it, so that a tab that answers keeps its shell, two tabs never share one, and a shell whose window was closed ends. Use before and after a change to PtySession's attach, release, probe, bind, onSocketGone or dispose, to PtyGateway's onConnection, resume, forget, endShell or sweepRevoked, or to DesktopSessions' shown, left, gone or end.
---

# Verify terminal sessions

One TLA+ model of one shell and the three sockets that ask for it: the tab that started it, the same tab after a
reload or on another network, and a second tab. The keep time, the sweep that looks for ended sign-ins, a log off and a
shell that ends by itself can come at any moment. TLC, a model checker, tries every order.

| Rule in `Shells.tla` | The harm when it breaks |
|---|---|
| `RunningStays`: a shell that a tab shows is not ended because its time is up | A program that somebody uses is killed |
| `OneTab`: two sockets never show one shell | Two tabs type into one program |
| `ClosedEnds`: a shell whose window was closed ends, it does not wait for a tab | Its program runs on for a day, and nobody knows |
| `SignedOutLoses`: the sweep takes the shell from the socket whose sign-in it found ended | A tab that was signed out still shows the shell |
| `AnsweringKeeps`: a tab that answers and is signed in keeps its shell | A Terminal that somebody uses is cut off |
| `AskerIsAnswered`: whoever asks for the shell gets it or is told that another tab has it | An empty Terminal that takes no keys |

A shell also ends when its own tab says so, when it exits, when its desktop is logged off or makes way on a full server,
and when nobody came back within `DESKTOP_KEEP_HOURS`. Those are meant.

## What it says

`RunningStays`, `OneTab` and `SignedOutLoses` hold for the code as it is (`Shells.today-rest.cfg`). Three rules break,
all in the 2 seconds in which the server waits for the answer to its ping:

| Config | The path | Breaks |
|---|---|---|
| `Shells.today.cfg` | A tab shows the shell. Two more ask for it, and each starts a ping of its own. The tab answers. That settles the second ping alone. The first one's timer still runs, and drops the tab that answered | `AnsweringKeeps` |
| `Shells.today-asker.cfg` | The same start. The first one that asked never gets an answer | `AskerIsAnswered` |
| `Shells.today-close.cfg` | A tab's old connection hangs, and it asks for its shell on a new one. The person closes the window while the server waits for the ping. Nobody listens to the new socket yet, so the shell waits for a tab | `ClosedEnds` |

`pty.replay.spec.ts` has each path on the real gateway, as a test that is expected to fail (`it.failing`), and one more
for the third: what is typed in those 2 seconds is lost too. The first two are
[brief 291](../../../corpus/briefs/todo/291-two-tabs-that-ask-for-one-shell-both-get-an-answer.md), the third is
[brief 292](../../../corpus/briefs/todo/292-what-a-page-says-while-it-waits-for-its-shell-counts.md).

With the fix of brief 291 alone all rules but `ClosedEnds` hold (`Shells.shared-ping.cfg`), with both all six
(`Shells.fixed.cfg`). Five configs each take one rule of the code away:

| Config | Without this | Breaks |
|---|---|---|
| `Shells.close-not-noted.cfg` | the `close` frame being kept until its socket ends | `ClosedEnds` |
| `Shells.two-holders.cfg` | the look whether a socket holds the shell already | `OneTab` |
| `Shells.clock-goes-on.cfg` | the keep time stopping when a tab is back | `RunningStays` |
| `Shells.no-release.cfg` | the sweep taking the shell from a socket | `SignedOutLoses` |
| `Shells.any-cookie.cfg` | the sweep looking whether the shell still has the sign-in it asked about | `AnsweringKeeps` |

What it leaves out: a password change and a restore. The Linux windows of a desktop, which share `DesktopSessions`. A
shell that no tab can come back to, because its socket gave no names. The output and what is typed. A tab that answers
the ping after more than 2 seconds: the code takes it for gone, and so does the model. The two tabs of one desktop have
the same names, so the server can't tell a duplicated tab from the tab itself.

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
3. A fix turns an `it.failing` red. Make it a plain `it`, set the constant in every `Shells.today*.cfg` to `TRUE`, and
   write the new result into `model.json`. Keep one config with `FALSE` under a name of its own, for the rule that the
   fix added.
4. `check-models.mjs sync verify-terminal-sessions` records the files' contents in `model.json`, once every run gives its
   recorded result. Run it only after the steps before.

A change to backpressure, to the kept output, to the shell's environment or to the start folder needs only step 4.
