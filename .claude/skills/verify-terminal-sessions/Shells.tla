------------------------------- MODULE Shells -------------------------------
(* One shell of a Terminal and the sockets that ask for it: a reload, a dropped network, a second tab, the keep time,
   the sweep that looks for ended sign-ins, a log off and a shell that ends by itself.

   One action is what runs between two `await`s, so everything else can come in after it. The comment over an action
   names its function. Methods without a class are PtySession's. *)
EXTENDS Integers, FiniteSets

CONSTANTS
  Sockets,          \* how many sockets ask for the shell, the first one that started it included
  NotesClose,       \* nine rules of the code, TRUE as it is: the tab's `close` frame is kept until its socket ends,
  LooksForHolder,   \* a shell that a socket holds takes no other,
  StopsClock,       \* the keep time stops when a tab is back,
  Releases,         \* the sweep takes the shell from a socket whose sign-in has ended,
  ComparesCookie,   \* and only while it is still the socket the sweep looked at,
  SharesProbe,      \* a second one who asks waits for the same ping,
  HearsAsker,       \* what a socket says while it waits counts, its `close` frame too,
  LooksAfterFolder, \* the sign-in is looked at again after the wait for the start folder, before the socket is let in,
  LooksAfterPing    \* and again after the wait for the ping

K == 1..Sockets
SignIns == {1, 2}

VARIABLES
  shell,       \* "runs", or what ended it: "window", "time", "desktop", "exit"
  socket,      \* what each socket is to the server: "none", "asks" (its start folder is looked up), "waits" (for the
               \* ping's answer), "shows", "refused", "closed"
  holder,      \* PtySession.socket: the socket that shows the shell, 0 for none
  here,        \* the sockets whose tab still answers; a dropped network takes one out without a word
  meant,       \* PtySession.closeMeant
  shut,        \* the sockets whose window the person closed while the socket was open
  clock,       \* DesktopSessions.left started the keep time, and it runs
  asking,      \* the sockets whose promise settleProbe settles
  pings,       \* for each socket that asked, the one its probe's timer drops, 0 when no timer runs
  signIn,      \* the sign-in of each socket, valid when it was let in
  valid,       \* the sign-ins that have not ended
  sweeping,    \* the ended sign-in that the sweep found on the shell's socket, 0 when no sweep waits
  taken,       \* the server took the shell from a tab that answers and is signed in
  behind,      \* a window was closed on the shell, and the shell waits for a tab all the same
  cut,         \* the keep time ended the shell while a tab showed it
  stale,       \* a socket got the shell on a sign-in that had ended
  missed       \* a sweep ended, and the socket it found with an ended sign-in still shows the shell

vars == <<shell, socket, holder, here, meant, shut, clock, asking, pings, signIn, valid, sweeping, taken, behind, cut,
          stale, missed>>

Init ==
  /\ shell = "runs"
  /\ socket = [k \in K |-> IF k = 1 THEN "shows" ELSE "none"] /\ holder = 1 /\ here = {1}
  /\ meant = FALSE /\ shut = {} /\ clock = FALSE
  /\ asking = {} /\ pings = [k \in K |-> 0]
  /\ signIn = [k \in K |-> 1] /\ valid = SignIns /\ sweeping = 0
  /\ taken = FALSE /\ behind = FALSE /\ cut = FALSE /\ stale = FALSE /\ missed = FALSE

(* Those of the asking sockets that are still open, those of them that are let in, and those that went after the person
   had closed their window. signedIn reads the database in the same turn as the ping's answer comes, so nothing comes
   between that look and `attach`. *)
Open == {a \in asking : socket[a] = "waits"}
SignedIn(a) == LooksAfterPing => signIn[a] \in valid
LetIn == {a \in Open : SignedIn(a)}
Closers == {a \in asking \cap shut : socket[a] = "closed" /\ SignedIn(a)}

(* settleProbe clears the timers of the promises it settles, and of no other *)
Settled == [k \in K |-> IF k \in asking THEN 0 ELSE pings[k]]

(* dispose, then PtyGateway.forget and DesktopSessions.gone. A socket that waits is refused: attach finds no shell. *)
Dispose(why) ==
  /\ shell' = why /\ holder' = 0 /\ clock' = FALSE /\ meant' = FALSE
  /\ socket' = [k \in K |-> IF k = holder THEN "closed" ELSE IF k \in Open THEN "refused" ELSE socket[k]]
  /\ asking' = {} /\ pings' = Settled

(* PtyGateway.resume, `attach`: attach and bind, then DesktopSessions.shown, then hear *)
Bind(k) ==
  /\ holder' = k /\ clock' = (clock /\ ~StopsClock)
  /\ meant' = (HearsAsker /\ k \in shut)
  /\ stale' = (stale \/ signIn[k] \notin valid)

(* onSocketGone for the socket that shows the shell. Then DesktopSessions.left starts the keep time, and settleProbe
   answers those that asked, in the code the first one first, here in any order. One that is let in gets the shell.
   One that went with a closed window ends it (gaveUp), as long as nobody has it. *)
OnSocketGone ==
  IF meant THEN Dispose("window") /\ UNCHANGED <<behind, stale>>
  ELSE
    /\ asking' = {} /\ pings' = Settled
    /\ \/ \E a \in LetIn :
            /\ Bind(a) /\ UNCHANGED <<shell, behind>>
            /\ socket' = [k \in K |-> CASE k = holder -> "closed"
                                        [] k = a -> "shows"
                                        [] k \in Open \ {a} -> "refused"
                                        [] OTHER -> socket[k]]
       \/ /\ HearsAsker /\ Closers # {}
          /\ shell' = "window" /\ holder' = 0 /\ clock' = FALSE /\ meant' = FALSE
          /\ socket' = [k \in K |-> IF k = holder THEN "closed" ELSE IF k \in Open THEN "refused" ELSE socket[k]]
          /\ UNCHANGED <<behind, stale>>
       \/ /\ LetIn = {} /\ (HearsAsker => Closers = {})
          /\ holder' = 0 /\ clock' = TRUE /\ meant' = FALSE /\ UNCHANGED <<shell, stale>>
          /\ socket' = [k \in K |-> IF k = holder THEN "closed" ELSE IF k \in Open THEN "refused" ELSE socket[k]]
          /\ behind' = (behind \/ Closers # {} \/ holder \in shut)

------------------------------------------------------------------------------
(* What the tabs do *)

(* A network that goes away. The server hears nothing. *)
Drop(k) ==
  /\ k \in here /\ here' = here \ {k}
  /\ UNCHANGED <<shell, socket, holder, meant, shut, clock, asking, pings, signIn, valid, sweeping, taken, behind, cut,
                 stale, missed>>

(* onClientMessage, the `close` frame: the person closed the window. PtyGateway.resume keeps that of a socket that
   waits. *)
OnCloseFrame(k) ==
  /\ k \in here \ shut /\ socket[k] \in {"shows", "waits"}
  /\ shut' = shut \cup {k}
  /\ meant' = (meant \/ (k = holder /\ NotesClose))
  /\ UNCHANGED <<shell, socket, holder, here, clock, asking, pings, signIn, valid, sweeping, taken, behind, cut,
                 stale, missed>>

(* bind, `close` and `error`: the server hears that a socket ended *)
SocketEnds(k) ==
  /\ socket[k] \in {"shows", "asks", "waits"}
  /\ here' = here \ {k}
  /\ IF k = holder THEN OnSocketGone
     ELSE /\ socket' = [socket EXCEPT ![k] = "closed"]
          /\ UNCHANGED <<shell, holder, meant, clock, asking, pings, behind, stale>>
  /\ UNCHANGED <<shut, signIn, valid, sweeping, taken, cut, missed>>

(* PtyGateway's upgrade handler, up to its wait for the start folder: a tab asks for the shell by its names, with a
   sign-in that is valid *)
Ask(k) ==
  /\ shell = "runs" /\ socket[k] = "none" /\ \A j \in K : j < k => socket[j] # "none"
  /\ socket' = [socket EXCEPT ![k] = "asks"] /\ here' = here \cup {k}
  /\ \E s \in valid : signIn' = [signIn EXCEPT ![k] = s]
  /\ UNCHANGED <<shell, holder, meant, shut, clock, asking, pings, valid, sweeping, taken, behind, cut, stale, missed>>

(* The handler after that wait, onConnection and resume, probe. When the shell has ended meanwhile, the tab gets a new
   one, which is not in this model. *)
Resume(k) ==
  /\ shell = "runs" /\ socket[k] = "asks"
  /\ IF LooksAfterFolder /\ signIn[k] \notin valid
     THEN /\ socket' = [socket EXCEPT ![k] = "refused"]
          /\ UNCHANGED <<holder, clock, meant, asking, pings, stale>>
     ELSE IF holder = 0 \/ ~LooksForHolder
     THEN socket' = [socket EXCEPT ![k] = "shows"] /\ Bind(k) /\ UNCHANGED <<asking, pings>>
     ELSE /\ socket' = [socket EXCEPT ![k] = "waits"]
          /\ IF SharesProbe /\ asking # {}
             THEN asking' = asking \cup {k} /\ UNCHANGED pings
             ELSE asking' = {k} /\ pings' = [pings EXCEPT ![k] = holder]
          /\ UNCHANGED <<holder, clock, meant, stale>>
  /\ UNCHANGED <<shell, here, shut, signIn, valid, sweeping, taken, behind, cut, missed>>

------------------------------------------------------------------------------
(* The ping *)

(* bind, `pong`: settleProbe(true). Whoever asked is refused: another tab has the shell. *)
OnPong ==
  /\ asking # {} /\ holder \in here
  /\ socket' = [k \in K |-> IF k \in Open THEN "refused" ELSE socket[k]]
  /\ asking' = {} /\ pings' = Settled
  /\ UNCHANGED <<shell, holder, here, meant, shut, clock, signIn, valid, sweeping, taken, behind, cut, stale, missed>>

(* probe, its timer: the pinged socket is dropped. A tab that is there answers in time, so a timer that still waits for
   its answer runs out only where nobody is. *)
ProbeTimeout(k) ==
  /\ pings[k] # 0 /\ (k \in asking => pings[k] \notin here)
  /\ IF holder = pings[k]
     THEN /\ taken' = (taken \/ (holder \in here \ shut /\ signIn[holder] \in valid))
          /\ here' = here \ {holder}
          /\ IF k \in asking THEN OnSocketGone
             ELSE \* the promise of this timer is lost, the timer is not
                  /\ asking = {} /\ holder' = 0 /\ clock' = TRUE /\ meant' = FALSE
                  /\ socket' = [socket EXCEPT ![holder] = "closed"]
                  /\ pings' = [pings EXCEPT ![k] = 0]
                  /\ UNCHANGED <<shell, asking, behind, stale>>
     ELSE pings' = [pings EXCEPT ![k] = 0]
          /\ UNCHANGED <<shell, socket, holder, here, meant, clock, asking, taken, behind, stale>>
  /\ UNCHANGED <<shut, signIn, valid, sweeping, cut, missed>>

------------------------------------------------------------------------------
(* What ends the shell, or takes it from its tab *)

(* onPtyExit *)
OnPtyExit ==
  /\ shell = "runs" /\ Dispose("exit")
  /\ UNCHANGED <<here, shut, signIn, valid, sweeping, taken, behind, cut, stale, missed>>

(* DesktopSessions.left, its clock: PtyGateway.endShell *)
KeepTimeEnds ==
  /\ shell = "runs" /\ clock /\ cut' = (cut \/ holder # 0) /\ Dispose("time")
  /\ UNCHANGED <<here, shut, signIn, valid, sweeping, taken, behind, stale, missed>>

(* DesktopSessions.end: a log off, or a full machine that needs the room *)
EndDesktop ==
  /\ shell = "runs" /\ Dispose("desktop")
  /\ UNCHANGED <<here, shut, signIn, valid, sweeping, taken, behind, cut, stale, missed>>

SignOut(s) ==
  /\ s \in valid /\ valid' = valid \ {s}
  /\ UNCHANGED <<shell, socket, holder, here, meant, shut, clock, asking, pings, signIn, sweeping, taken, behind, cut,
                 stale, missed>>

(* PtyGateway.sweepRevoked: up to the answer about the socket's sign-in *)
SweepAsks ==
  /\ sweeping = 0 /\ holder # 0 /\ signIn[holder] \notin valid
  /\ sweeping' = signIn[holder]
  /\ UNCHANGED <<shell, socket, holder, here, meant, shut, clock, asking, pings, signIn, valid, taken, behind, cut,
                 stale, missed>>

(* PtyGateway.sweepRevoked after it, and release *)
Release ==
  /\ sweeping # 0 /\ sweeping' = 0
  /\ IF holder # 0 /\ Releases /\ (ComparesCookie => signIn[holder] = sweeping)
     THEN /\ taken' = (taken \/ (holder \in here \ shut /\ signIn[holder] \in valid))
          /\ here' = here \ {holder}
          /\ OnSocketGone
          /\ UNCHANGED missed
     ELSE /\ missed' = (missed \/ (holder # 0 /\ signIn[holder] = sweeping))
          /\ UNCHANGED <<shell, socket, holder, here, meant, clock, asking, pings, taken, behind, stale>>
  /\ UNCHANGED <<shut, signIn, valid, cut>>

Rest == UNCHANGED vars

Next ==
  \/ \E k \in K : Drop(k) \/ OnCloseFrame(k) \/ SocketEnds(k) \/ Ask(k) \/ Resume(k) \/ ProbeTimeout(k)
  \/ \E s \in SignIns : SignOut(s)
  \/ OnPong \/ OnPtyExit \/ KeepTimeEnds \/ EndDesktop \/ SweepAsks \/ Release \/ Rest

Spec == Init /\ [][Next]_vars

------------------------------------------------------------------------------
(* A shell that a tab shows is not ended because its time is up. *)
RunningStays == ~cut

(* Two sockets never show one shell. *)
OneTab == Cardinality({k \in K : socket[k] = "shows"}) <= 1

(* A shell whose window was closed ends. It does not wait for a tab. *)
ClosedEnds == ~behind

(* The sweep takes the shell from the socket whose sign-in it found ended. *)
SignedOutLoses == ~missed

(* A socket gets the shell only on a sign-in that was looked at, and valid, after the last wait before it. *)
OnlySignedIn == ~stale

(* A tab that answers and is signed in keeps its shell. *)
AnsweringKeeps == ~taken

(* Whoever asks for the shell gets it, or is told that another tab has it or that its sign-in has ended. *)
AskerIsAnswered == \A k \in K : socket[k] = "waits" => k \in asking \/ pings[k] # 0
==============================================================================
