------------------------------ MODULE Installs ------------------------------
(* Installs and uninstalls of one app, a check of its URL, its server and a restart of the backend.

   One action is what runs between two `await`s, so everything else can come in after it. The comment over an action
   names its function. Methods without a class are MarketplaceService's. *)
EXTENDS Integers, Sequences, FiniteSets

CONSTANTS
  Installs, Uninstalls, Restarts,  \* how many of each there can be
  OneQueue,                  \* six rules of the code, TRUE as it is: builds and URL checks take turns,
  RefusesWhileInstalling,    \* an uninstall is refused while an install of the app waits or runs,
  RefusesWhileUninstalling,  \* an app being uninstalled takes no install and starts no server,
  DismissesFailuresOnly,     \* Dismiss is refused while an install of the app waits or runs,
  KeepsAccepted,             \* an accepted install is in the database until it is installed or dealt with,
  KeepsQueuedClone           \* and a clean-up leaves the clone of an accepted install until its build has ended

I == 1..Installs
U == 1..Uninstalls

(* The build folders: the one of the app that is there at first, one for each install, and the clone of the URL check.
   `Check` is also the check itself in the queue. *)
First == 0
Check == Installs + 1
None == -1

VARIABLES
  queue, running,   \* the work that waits, in order, and the work that runs
  build,            \* where each install is
  cloned,           \* the installs that build the checked clone in place
  job,              \* the install whose Job `jobs` has under the app's id, 0 for none
  saved,            \* the one the table marketplace_installs has, where KeepsAccepted
  uninstall,        \* where each uninstall is
  names,            \* the folders each clean-up read and still has to remove, installs first, then uninstalls
  check,            \* where the URL check is: PendingInspections holds its folder while "cloning" or "held"
  dirs, row,        \* the build folders on the disk, and the one the app's row names
  server,           \* the app's server runs
  untouched,        \* the uninstalls since whose start no install was accepted
  gone,             \* "uninstalled" was answered, and no install was accepted since that uninstall was asked for
  settled,          \* the ended installs that the person has installed over, uninstalled or dismissed since
  restarts

vars == <<queue, running, build, cloned, job, saved, uninstall, names, check, dirs, row, server, untouched, gone,
          settled, restarts>>

Init ==
  /\ queue = <<>> /\ running = {}
  /\ build = [i \in I |-> "none"] /\ cloned = {} /\ job = 0 /\ saved = 0
  /\ uninstall = [u \in U |-> "none"]
  /\ names = [n \in I \X {"build"} \cup U \X {"uninstall"} |-> {}]
  /\ check = "none"
  /\ dirs = {First} /\ row = First /\ server = TRUE
  /\ untouched = {} /\ gone = FALSE /\ settled = {} /\ restarts = 0

Waits(i) == build[i] \in {"queued", "fetching", "built", "stopping"}
Ended(i) == build[i] \in {"written", "cleaning", "done", "failed", "cut"}
Folder(i) == IF i \in cloned THEN Check ELSE i

(* isInstalling *)
Installing == job # 0 /\ Waits(job)

(* The map `uninstalling` *)
Uninstalling == \E u \in U : uninstall[u] \in {"stopping", "deleted", "cleaning"}

(* PendingInspections.holds, and the set `acceptedClones` *)
Holds(d) ==
  /\ d = Check
  /\ \/ check \in {"cloning", "held"}
     \/ KeepsQueuedClone /\ \E i \in cloned : Waits(i)

------------------------------------------------------------------------------
(* What the person asks for *)

(* install and enqueue, installFromUrl and enqueue: no await from the check to the queue, the database's row included.
   `install` is also the way back to an app from a URL whose accepted install failed: it fetches the commit again. *)
Accept(i) ==
  /\ build[i] = "none" /\ \A j \in I : j < i => build[j] # "none"
  /\ ~Installing
  /\ RefusesWhileUninstalling => ~Uninstalling
  /\ build' = [build EXCEPT ![i] = "queued"]
  /\ queue' = Append(queue, i)
  /\ job' = i /\ saved' = IF KeepsAccepted THEN i ELSE 0
  /\ untouched' = {} /\ gone' = FALSE
  /\ settled' = settled \cup {j \in I : Ended(j)}
  /\ UNCHANGED <<running, uninstall, names, dirs, row, server, restarts>>

Install(i) == Accept(i) /\ UNCHANGED <<cloned, check>>

(* MarketplaceUrlApps.install, after its last await: installFromUrl, then PendingInspections.take *)
InstallFromUrl(i) == check = "held" /\ Accept(i) /\ cloned' = cloned \cup {i} /\ check' = "over"

(* MarketplaceUrlApps.inspect: runQueued *)
Inspect ==
  /\ check = "none" /\ check' = "queued" /\ queue' = Append(queue, Check)
  /\ UNCHANGED <<running, build, cloned, job, saved, uninstall, names, dirs, row, server, untouched, gone, settled,
                 restarts>>

(* PendingInspections.cancel and sweep *)
Cancel ==
  /\ check = "held" /\ check' = "over" /\ dirs' = dirs \ {Check}
  /\ UNCHANGED <<queue, running, build, cloned, job, saved, uninstall, names, row, server, untouched, gone, settled,
                 restarts>>

(* uninstall, up to its first await: MarketplaceServers.stop forgets the server at once and then waits for its end *)
Uninstall(u) ==
  /\ uninstall[u] = "none" /\ \A v \in U : v < u => uninstall[v] # "none"
  /\ RefusesWhileInstalling => ~Installing
  /\ row # None \/ job # 0
  /\ uninstall' = [uninstall EXCEPT ![u] = "stopping"]
  /\ server' = FALSE
  /\ untouched' = untouched \cup {u}
  /\ settled' = settled \cup {j \in I : Ended(j)}
  /\ UNCHANGED <<queue, running, build, cloned, job, saved, names, check, dirs, row, gone, restarts>>

(* dismissFailure, which has no await: the person has read the failure of an installed app *)
Dismiss ==
  /\ row # None /\ job # 0
  /\ DismissesFailuresOnly => ~Installing
  /\ job' = 0 /\ saved' = 0
  /\ settled' = settled \cup {j \in I : Ended(j)}
  /\ UNCHANGED <<queue, running, build, cloned, uninstall, names, check, dirs, row, server, untouched, gone, restarts>>

(* MarketplaceServers.acquire and serverSpec: an open window asks for its server *)
Acquire ==
  /\ ~server /\ row # None /\ ~Installing
  /\ RefusesWhileUninstalling => ~Uninstalling
  /\ server' = TRUE
  /\ UNCHANGED <<queue, running, build, cloned, job, saved, uninstall, names, check, dirs, row, untouched, gone,
                 settled, restarts>>

------------------------------------------------------------------------------
(* The queue: the next piece of work starts when the one before it has ended *)

StartNext ==
  /\ queue # <<>> /\ (OneQueue => running = {})
  /\ LET next == Head(queue) IN
     /\ queue' = Tail(queue) /\ running' = running \cup {next}
     /\ IF next = Check
        THEN check' = "cloning" /\ dirs' = dirs \cup {Check} /\ UNCHANGED build
        ELSE /\ build' = [build EXCEPT ![next] = "fetching"]
             /\ dirs' = IF next \in cloned THEN dirs ELSE dirs \cup {next}
             /\ UNCHANGED check
  /\ UNCHANGED <<cloned, job, saved, uninstall, names, row, server, untouched, gone, settled, restarts>>

(* MarketplaceUrlApps.check: the clone is there and waits for the answer, or it is no app *)
CheckEnds ==
  /\ check = "cloning" /\ running' = running \ {Check}
  /\ \/ check' = "held" /\ UNCHANGED dirs
     \/ check' = "over" /\ dirs' = dirs \ {Check}
  /\ UNCHANGED <<queue, build, cloned, job, saved, uninstall, names, row, server, untouched, gone, settled, restarts>>

(* build: the fetch, the commands and the look at what they made. They need the folder. *)
BuildMakesOutput(i) ==
  /\ build[i] = "fetching" /\ Folder(i) \in dirs
  /\ build' = [build EXCEPT ![i] = "built"]
  /\ UNCHANGED <<queue, running, cloned, job, saved, uninstall, names, check, dirs, row, server, untouched, gone,
                 settled, restarts>>

(* build, fail: for any reason, a folder that is gone among them. The Job says "failed", wherever it is. *)
BuildFails(i) ==
  /\ build[i] = "fetching"
  /\ build' = [build EXCEPT ![i] = "failed"]
  /\ dirs' = dirs \ {Folder(i)} /\ running' = running \ {i}
  /\ UNCHANGED <<queue, cloned, job, saved, uninstall, names, check, row, server, untouched, gone, settled, restarts>>

(* build: MarketplaceServers.stop *)
BuildStopsServer(i) ==
  /\ build[i] = "built" /\ build' = [build EXCEPT ![i] = "stopping"] /\ server' = FALSE
  /\ UNCHANGED <<queue, running, cloned, job, saved, uninstall, names, check, dirs, row, untouched, gone, settled,
                 restarts>>

(* build: the transaction of the INSERT and forgetAccepted, and jobs.delete(id), whichever Job that is *)
BuildWritesRow(i) ==
  /\ build[i] = "stopping" /\ build' = [build EXCEPT ![i] = "written"]
  /\ row' = Folder(i) /\ job' = 0 /\ saved' = 0
  /\ UNCHANGED <<queue, running, cloned, uninstall, names, check, dirs, server, untouched, gone, settled, restarts>>

(* build, removeBuilds: the listing *)
BuildReadsNames(i) ==
  /\ build[i] = "written" /\ build' = [build EXCEPT ![i] = "cleaning"]
  /\ names' = [names EXCEPT ![<<i, "build">>] = dirs \ {Folder(i)}]
  /\ UNCHANGED <<queue, running, cloned, job, saved, uninstall, check, dirs, row, server, untouched, gone, settled,
                 restarts>>

(* build, removeBuilds: one folder, or the end *)
BuildRemovesOld(i) ==
  /\ build[i] = "cleaning"
  /\ LET left == names[<<i, "build">>] IN
     IF left = {}
     THEN build' = [build EXCEPT ![i] = "done"] /\ running' = running \ {i} /\ UNCHANGED <<names, dirs>>
     ELSE \E d \in left :
            /\ names' = [names EXCEPT ![<<i, "build">>] = left \ {d}]
            /\ dirs' = IF Holds(d) THEN dirs ELSE dirs \ {d}
            /\ UNCHANGED <<build, running>>
  /\ UNCHANGED <<queue, cloned, job, saved, uninstall, check, row, server, untouched, gone, settled, restarts>>

------------------------------------------------------------------------------
(* The rest of an uninstall *)

(* uninstall: its data could not be removed, so the app stays installed and the answer says so *)
UninstallStops(u) ==
  /\ uninstall[u] = "stopping" /\ uninstall' = [uninstall EXCEPT ![u] = "refused"]
  /\ UNCHANGED <<queue, running, build, cloned, job, saved, names, check, dirs, row, server, untouched, gone, settled,
                 restarts>>

(* uninstall: the transaction of the DELETE and forgetAccepted, jobs.delete(id) and urlJobs.delete(id) *)
UninstallDeletesRow(u) ==
  /\ uninstall[u] = "stopping" /\ uninstall' = [uninstall EXCEPT ![u] = "deleted"]
  /\ row' = None /\ job' = 0 /\ saved' = 0
  /\ UNCHANGED <<queue, running, build, cloned, names, check, dirs, server, untouched, gone, settled, restarts>>

(* uninstall, removeBuilds: the listing *)
UninstallReadsNames(u) ==
  /\ uninstall[u] = "deleted" /\ uninstall' = [uninstall EXCEPT ![u] = "cleaning"]
  /\ names' = [names EXCEPT ![<<u, "uninstall">>] = dirs]
  /\ UNCHANGED <<queue, running, build, cloned, job, saved, check, dirs, row, server, untouched, gone, settled,
                 restarts>>

(* uninstall, removeBuilds: one folder, or the answer *)
UninstallRemovesBuild(u) ==
  /\ uninstall[u] = "cleaning"
  /\ LET left == names[<<u, "uninstall">>] IN
     IF left = {}
     THEN /\ uninstall' = [uninstall EXCEPT ![u] = "done"]
          /\ gone' = (gone \/ u \in untouched)
          /\ UNCHANGED <<names, dirs>>
     ELSE \E d \in left :
            /\ names' = [names EXCEPT ![<<u, "uninstall">>] = left \ {d}]
            /\ dirs' = IF Holds(d) THEN dirs ELSE dirs \ {d}
            /\ UNCHANGED <<uninstall, gone>>
  /\ UNCHANGED <<queue, running, build, cloned, job, saved, check, row, server, untouched, settled, restarts>>

------------------------------------------------------------------------------
(* The backend stops and starts again: what was in memory is gone, failCutOffInstalls makes a failed Job of the install
   that the database still has, and sweepStaleBuilds removes the builds that no row names *)
SweepStaleBuilds ==
  /\ restarts < Restarts /\ restarts' = restarts + 1
  /\ queue' = <<>> /\ running' = {}
  /\ build' = [i \in I |-> CASE Waits(i) -> IF saved = i THEN "failed" ELSE "cut"
                             [] build[i] \in {"written", "cleaning"} -> "done"
                             [] OTHER -> build[i]]
  /\ job' = saved
  /\ uninstall' = [u \in U |-> IF uninstall[u] \in {"stopping", "deleted", "cleaning"} THEN "refused" ELSE uninstall[u]]
  /\ names' = [n \in DOMAIN names |-> {}]
  /\ check' = IF check = "none" THEN "none" ELSE "over"
  /\ dirs' = dirs \cap {row}
  /\ server' = FALSE
  /\ UNCHANGED <<cloned, saved, row, untouched, gone, settled>>

Rest == UNCHANGED vars

Next ==
  \/ \E i \in I : Install(i) \/ InstallFromUrl(i) \/ BuildMakesOutput(i) \/ BuildFails(i) \/ BuildStopsServer(i)
                  \/ BuildWritesRow(i) \/ BuildReadsNames(i) \/ BuildRemovesOld(i)
  \/ \E u \in U : Uninstall(u) \/ UninstallStops(u) \/ UninstallDeletesRow(u) \/ UninstallReadsNames(u)
                  \/ UninstallRemovesBuild(u)
  \/ Dismiss \/ Inspect \/ Cancel \/ CheckEnds \/ StartNext \/ Acquire \/ SweepStaleBuilds \/ Rest

Spec == Init /\ [][Next]_vars

------------------------------------------------------------------------------
(* An install that was accepted ends as the installed app or as a failure in the list. *)
InstallIsSeen == \A i \in I : Ended(i) /\ i \notin settled => row = Folder(i) \/ job = i

(* After "uninstalled" the app has no row and no build, until somebody installs it again. A check of its URL may have
   its clone there. *)
GoneStaysGone == gone => row = None /\ dirs \subseteq (IF check \in {"cloning", "held"} THEN {Check} ELSE {})

(* After "uninstalled" its server does not run. *)
GoneStopsServer == gone => ~server

(* An installed app has the folder its row names. *)
RowHasFiles == row # None => row \in dirs

(* One build or URL check runs at a time. *)
OneAtATime == Cardinality(running) <= 1

(* The clone of an accepted install stays until its build has ended. *)
CloneStays == \A i \in cloned : Waits(i) => Check \in dirs
==============================================================================
