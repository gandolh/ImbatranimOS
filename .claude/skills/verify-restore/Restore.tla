------------------------------ MODULE Restore ------------------------------
(* One restore of a backup, from the undo file to the last delete, and what a start does after a stop.

   Every action is one change on the disk, so a stop can come after each of them. The comment over an action
   names its function. The process may stop `Stops` times and the disk may refuse `Refusals` changes. *)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  DatabaseBeside,       \* TRUE: the database lies in no entry that the backup brings
  Stops,
  Refusals,
  WritesPlan,           \* the five rules of the code, TRUE as it is: the undo file comes before the first move,
  KeepsDatabase,        \* the old database stays until the undo file goes,
  PlanBeforeCopy,       \* the staged copy stays as long as the undo file is there,
  ForgetsAfterOwnUndo,  \* the restore's own undo ends without the file, also when a step failed,
  KeepsNewer            \* and an undo puts what lies in an old entry's place beside the old files

(* The backup's entries, in the order of the swap. The home had the first two; `system` holds the database. *)
Entries == <<"system", "letters", "music">>
Order == IF DatabaseBeside THEN Append(Entries, "database") ELSE Entries
Items == {Order[i] : i \in DOMAIN Order}
HadOld == Items \ {"music"}

VARIABLES
  pc,                   \* what the process does next; "off" when there is none
  at,                   \* the entry it is at
  live, parked, staged, \* what lies in the home, in the rollback folder and in the staging folder
  spare,                \* what an undo moved into the staging folder under a name of its own,
  newer,                \* and what into the rollback folder, which no start deletes while something lies in it
  plan,                 \* the undo file is there
  done,                 \* the restore counts as done
  kept,                 \* the restore told that some old files could not go back
  mine,                 \* what the person made or changed since the desktop opened again
  stops, refusals

vars == <<pc, at, live, parked, staged, spare, newer, plan, done, kept, mine, stops, refusals>>
disk == <<live, parked, staged, spare, newer, plan>>

Init ==
  /\ pc = "plan" /\ at = 1
  /\ live = [i \in Items |-> IF i \in HadOld THEN "old" ELSE "none"]
  /\ parked = [i \in Items |-> "none"]
  /\ staged = [i \in Items |-> "new"]
  /\ spare = {} /\ newer = {} /\ plan = FALSE /\ done = FALSE /\ kept = FALSE /\ mine = {}
  /\ stops = 0 /\ refusals = 0

n == Order[at]

------------------------------------------------------------------------------
(* The restore: BackupService.applyUpload *)

(* writeRestorePlan *)
WritePlan ==
  /\ pc = "plan" /\ pc' = "park" /\ plan' = WritesPlan
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, done, kept, mine, stops, refusals>>

(* swapIn, its first rename; for the database, the first rename of DbService.replaceWith *)
Park ==
  /\ pc = "park" /\ pc' = "move"
  /\ live' = [live EXCEPT ![n] = "none"]
  /\ parked' = [parked EXCEPT ![n] = live[n]]
  /\ UNCHANGED <<at, staged, spare, newer, plan, done, kept, mine, stops, refusals>>

(* swapIn, its second rename; for the database, the second one of replaceWith *)
Move ==
  /\ pc = "move"
  /\ live' = [live EXCEPT ![n] = staged[n]]
  /\ staged' = [staged EXCEPT ![n] = "none"]
  /\ parked' = IF n = "database" /\ ~KeepsDatabase THEN [parked EXCEPT ![n] = "none"] ELSE parked
  /\ IF at < Len(Order) THEN pc' = "park" /\ at' = at + 1 ELSE pc' = "forget" /\ at' = at
  /\ UNCHANGED <<spare, newer, plan, done, kept, mine, stops, refusals>>

(* removeRestorePlan, the last step of installDatabase *)
Forget ==
  /\ pc = "forget" /\ pc' = "tidy staged" /\ plan' = FALSE /\ done' = TRUE
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, kept, mine, stops, refusals>>

(* Any of those fails: the restore undoes itself, with what it has in memory *)
Fails ==
  /\ pc \in {"park", "move", "forget"} /\ refusals < Refusals
  /\ pc' = "own away" /\ refusals' = refusals + 1
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, plan, done, kept, mine, stops>>

(* runUndo, the inverse of the second rename. The old database goes over the new one instead. *)
OwnAway ==
  /\ pc = "own away" /\ pc' = "own back"
  /\ \/ /\ live[n] = "new" /\ n # "database"
        /\ live' = [live EXCEPT ![n] = "none"] /\ staged' = [staged EXCEPT ![n] = "new"]
        /\ UNCHANGED <<kept, refusals>>
     \/ /\ live[n] = "new" /\ n # "database" /\ refusals < Refusals
        /\ refusals' = refusals + 1 /\ kept' = TRUE
        /\ UNCHANGED <<live, staged>>
     \/ /\ live[n] # "new" \/ n = "database"
        /\ UNCHANGED <<live, staged, kept, refusals>>
  /\ UNCHANGED <<at, parked, spare, newer, plan, done, mine, stops>>

(* runUndo, the inverse of the first rename; it goes on after a step that failed. A folder that could not go away
   fails it again, without the disk refusing anything. *)
OwnBack ==
  /\ pc = "own back"
  /\ IF at > 1 THEN pc' = "own away" /\ at' = at - 1 ELSE pc' = "own forget" /\ at' = at
  /\ \/ /\ parked[n] # "none"
        /\ live' = [live EXCEPT ![n] = parked[n]] /\ parked' = [parked EXCEPT ![n] = "none"]
        /\ UNCHANGED <<kept, refusals>>
     \/ /\ parked[n] # "none" /\ refusals < Refusals
        /\ refusals' = refusals + 1 /\ kept' = TRUE
        /\ UNCHANGED <<live, parked>>
     \/ /\ parked[n] # "none" /\ live[n] = "new" /\ n # "database"
        /\ kept' = TRUE
        /\ UNCHANGED <<live, parked, refusals>>
     \/ /\ parked[n] = "none"
        /\ UNCHANGED <<live, parked, kept, refusals>>
  /\ UNCHANGED <<staged, spare, newer, plan, done, mine, stops>>

(* removeRestorePlan after runUndo. When the disk refuses it, both folders stay. *)
OwnForget ==
  /\ pc = "own forget"
  /\ \/ /\ pc' = "tidy staged" /\ plan' = IF ForgetsAfterOwnUndo THEN FALSE ELSE plan
        /\ UNCHANGED refusals
     \/ /\ refusals < Refusals /\ refusals' = refusals + 1
        /\ pc' = IF PlanBeforeCopy THEN "open" ELSE "tidy staged"
        /\ UNCHANGED plan
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, done, kept, mine, stops>>

(* applyUpload's `finally` *)
TidyStaged ==
  /\ pc = "tidy staged" /\ pc' = "tidy parked"
  /\ staged' = [i \in Items |-> "none"] /\ spare' = {}
  /\ UNCHANGED <<at, live, parked, newer, plan, done, kept, mine, stops, refusals>>

TidyParked ==
  /\ pc = "tidy parked" /\ pc' = "open"
  /\ parked' = IF kept THEN parked ELSE [i \in Items |-> "none"]
  /\ UNCHANGED <<at, live, staged, spare, newer, plan, done, kept, mine, stops, refusals>>

------------------------------------------------------------------------------
(* A stop, and the start after it: DbService.onModuleInit, then BackupService.onApplicationBootstrap *)

Stop ==
  /\ pc # "off" /\ stops < Stops
  /\ pc' = "off" /\ stops' = stops + 1
  /\ UNCHANGED <<at, disk, done, kept, mine, refusals>>

Start ==
  /\ pc = "off"
  /\ IF plan THEN pc' = "undo" /\ at' = Len(Order) ELSE pc' = "sweep" /\ at' = 1
  /\ UNCHANGED <<disk, done, kept, mine, stops, refusals>>

(* What the undo does at the entry it is at, from what lies on the disk *)
TakesAway == IF parked[n] # "none" THEN n # "database" /\ live[n] # "none"
             ELSE n \notin HadOld /\ staged[n] = "none" /\ live[n] # "none"
PutsBack == ~TakesAway /\ parked[n] # "none"

(* undoRestore: the live entry goes to the staging folder. When the staged copy is back there already, what lies
   in the entry's place is somebody's new work or a closed start's log, and goes to the rollback folder. *)
UndoAway ==
  /\ pc = "undo" /\ at > 0 /\ TakesAway
  /\ live' = [live EXCEPT ![n] = "none"]
  /\ \/ staged[n] = "none" /\ staged' = [staged EXCEPT ![n] = live[n]] /\ UNCHANGED <<spare, newer>>
     \/ staged[n] # "none" /\ KeepsNewer /\ newer' = newer \cup {live[n]} /\ UNCHANGED <<staged, spare>>
     \/ staged[n] # "none" /\ ~KeepsNewer /\ spare' = spare \cup {live[n]} /\ UNCHANGED <<staged, newer>>
  /\ UNCHANGED <<pc, at, parked, plan, done, kept, mine, stops, refusals>>

(* undoRestore: the old one goes back, the database over the new one *)
UndoBack ==
  /\ pc = "undo" /\ at > 0 /\ PutsBack
  /\ live' = [live EXCEPT ![n] = parked[n]] /\ parked' = [parked EXCEPT ![n] = "none"]
  /\ at' = at - 1
  /\ UNCHANGED <<pc, staged, spare, newer, plan, done, kept, mine, stops, refusals>>

UndoNothing ==
  /\ pc = "undo" /\ at > 0 /\ ~TakesAway /\ ~PutsBack
  /\ at' = at - 1
  /\ UNCHANGED <<pc, disk, done, kept, mine, stops, refusals>>

UndoForget ==
  /\ pc = "undo" /\ at = 0 /\ pc' = "sweep" /\ at' = 1 /\ plan' = FALSE
  /\ UNCHANGED <<live, parked, staged, spare, newer, done, kept, mine, stops, refusals>>

(* A refused step ends the undo there, and the desktop stays closed *)
UndoRefused ==
  /\ pc = "undo" /\ refusals < Refusals
  /\ IF at = 0 THEN TRUE ELSE TakesAway \/ PutsBack
  /\ pc' = "closed" /\ at' = 1 /\ refusals' = refusals + 1
  /\ UNCHANGED <<disk, done, kept, mine, stops>>

(* LogService.onModuleInit makes its folder also when the desktop stays closed *)
LogFolder ==
  /\ pc = "closed" /\ live["system"] = "none"
  /\ live' = [live EXCEPT !["system"] = "log"]
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, done, kept, mine, stops, refusals>>

(* Somebody writes in a free place of the home while no desktop is open, from outside the container say *)
Writes(i) ==
  /\ pc \in {"off", "closed"} /\ i # "database" /\ live[i] = "none"
  /\ live' = [live EXCEPT ![i] = "mine"]
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, done, kept, mine, stops, refusals>>

(* onApplicationBootstrap deletes the staged copy, unless an undo file is there *)
Sweep ==
  /\ pc = "sweep" /\ pc' = "open"
  /\ staged' = [i \in Items |-> "none"] /\ spare' = {}
  /\ UNCHANGED <<at, live, parked, newer, plan, done, kept, mine, stops, refusals>>

------------------------------------------------------------------------------
(* The person works on: a new entry, or a change in one that the backup brought *)
Works(i) ==
  /\ pc = "open" /\ i # "database" /\ live[i] \in {"none", "new"}
  /\ live' = [live EXCEPT ![i] = IF live[i] = "none" THEN "mine" ELSE "changed"] /\ mine' = mine \cup {i}
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, done, kept, stops, refusals>>

Rests == pc \in {"open", "closed"} /\ UNCHANGED vars

Next ==
  \/ WritePlan \/ Park \/ Move \/ Forget \/ Fails
  \/ OwnAway \/ OwnBack \/ OwnForget \/ TidyStaged \/ TidyParked
  \/ Stop \/ Start \/ UndoAway \/ UndoBack \/ UndoNothing \/ UndoForget \/ UndoRefused \/ LogFolder \/ Sweep
  \/ \E i \in Items : Works(i) \/ Writes(i)
  \/ Rests

Spec == Init /\ [][Next]_vars

------------------------------------------------------------------------------
(* Until the restore is done, every old file is in exactly one place, the home or the rollback folder *)
OldOnce ==
  ~done => \A i \in HadOld : /\ (live[i] = "old") # (parked[i] = "old")
                             /\ staged[i] # "old"
                             /\ "old" \notin spare \cup newer

(* An open desktop has all the old files in their places and nothing of the backup, unless the restore was done
   or said itself that some could not go back *)
OpenMeansWhole ==
  pc = "open" /\ ~done /\ ~kept => /\ \A i \in HadOld : live[i] = "old"
                                   /\ live["music"] \in {"none", "mine"}

(* No start moves what the person made or changed since *)
MineStays == \A i \in mine : live[i] \in {"mine", "changed"}

(* Nothing that the person or a closed start made in a free place is in a folder that a start deletes *)
NewWorkKept == \A i \in Items : {"mine", "log"} \cap (spare \cup {staged[i]}) = {}
=============================================================================
