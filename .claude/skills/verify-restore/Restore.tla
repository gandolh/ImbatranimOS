------------------------------ MODULE Restore ------------------------------
(* One restore of a backup, from the undo file to the last delete, and what a start does after a stop.

   Every action is one change on the disk, so a stop can come after each of them. The comment over an action
   names its function. The process may stop `Stops` times and the disk may refuse `Refusals` changes. *)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  DatabaseBeside,       \* TRUE: the database lies in no entry that the backup brings
  Stops,
  Refusals,
  ByHand,               \* TRUE: somebody also deletes an entry of the staged copy by hand
  WritesPlan,           \* the eleven rules of the code, TRUE as it is: the undo file comes before the first move,
  KeepsDatabase,        \* the old database stays until the undo file goes,
  PlanBeforeCopy,       \* the staged copy stays as long as the undo file is there,
  ForgetsAfterOwnUndo,  \* the restore's own undo ends without the file, also when a step failed,
  KeepsNewer,           \* an undo puts what lies in an old entry's place beside the old files,
  LeavesNotice,         \* it leaves a file in the home that says the person has to be told,
  ShutsEvery,           \* it gives a read-only folder its mode back also where it moved nothing,
  Marks,                \* a mark beside the undo file says that the desktop went on, and an undo with it keeps all,
  AsksDisk,             \* one without it keeps what changed since the undo file was written,
  TellsFirst,           \* the notice is there before a start moves anything,
  TellsTruth            \* and an undo with the mark that has nothing to move leaves none

(* The backup's entries, in the order of the swap. The home had the first two; `system` holds the database. *)
Entries == <<"system", "letters", "music">>
Order == IF DatabaseBeside THEN Append(Entries, "database") ELSE Entries
Items == {Order[i] : i \in DOMAIN Order}
HadOld == Items \ {"music"}

(* The old ones that are read-only folders. Linux moves no such folder into another one: it has to be opened first. *)
ReadOnly == {"system", "letters"}

VARIABLES
  pc,                   \* what the process does next; "off" when there is none
  at,                   \* the entry it is at
  live, parked, staged, \* what lies in the home, in the rollback folder and in the staging folder
  spare,                \* what an undo moved into the staging folder under a name of its own, or wrote over,
  newer,                \* and what into the rollback folder, which no start deletes while something lies in it
  log,                  \* where the log of the backup's database lies, with the rows written since
  plan,                 \* the undo file is there
  mark,                 \* and the mark
  done,                 \* the restore counts as done
  kept,                 \* the restore told that some old files could not go back
  mine,                 \* what the person made or changed since the desktop opened again
  notice,               \* the empty file is there that says an undone restore has to be told
  word,                 \* the running desktop has the word about it for the first one who asks
  owed,                 \* nobody was told yet; "here" when only the start that did the undo can do it
  cut,                  \* a stop came before the restore told how it ended, or a start moved something back
  loose,                \* the old read-only folders that are open now, wherever they lie
  unshut,               \* those that the restore's own undo could not close: the log names them
  returned,             \* what this process moved back; it counts only where ShutsEvery is FALSE
  stops, refusals

told == <<notice, word, owed, cut>>
modes == <<loose, unshut, returned>>
vars == <<pc, at, live, parked, staged, spare, newer, log, plan, mark, done, kept, mine, told, modes, stops, refusals>>
rest == <<log, mark>>
disk == <<live, parked, staged, spare, newer, plan, rest>>

Init ==
  /\ pc = "plan" /\ at = 1
  /\ live = [i \in Items |-> IF i \in HadOld THEN "old" ELSE "none"]
  /\ parked = [i \in Items |-> "none"]
  /\ staged = [i \in Items |-> "new"]
  /\ spare = {} /\ newer = {} /\ log = "none" /\ plan = FALSE /\ mark = FALSE /\ done = FALSE /\ kept = FALSE /\ mine = {}
  /\ notice = FALSE /\ word = FALSE /\ owed = "no" /\ cut = FALSE
  /\ loose = {} /\ unshut = {} /\ returned = {}
  /\ stops = 0 /\ refusals = 0

n == Order[at]

(* What follows when the undo file can't go. The desktop closes only when no database is at its place, and also then it
   stays open on one that the restore had not come to: that one is open wherever its folder lies. *)
Stuck == {"own mark"} \cup (IF live[IF DatabaseBeside THEN "database" ELSE "system"] = "none" THEN {"closed"} ELSE {})

(* Whether Linux moves the old one *)
Movable == n \in ReadOnly => n \in loose

(* What giveOldModes closes: an old folder in its place, whoever moved it *)
Closes == n \in ReadOnly /\ parked[n] = "none" /\ live[n] = "old" /\ (ShutsEvery \/ n \in returned)
Returns == returned' = IF ShutsEvery THEN {} ELSE returned \cup {n}

------------------------------------------------------------------------------
(* The restore: BackupService.applyUpload *)

(* writeRestorePlan *)
WritePlan ==
  /\ pc = "plan" /\ pc' = "park" /\ plan' = WritesPlan
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, done, kept, mine, stops, refusals, told, modes, rest>>

(* swapIn, openFolder: the old folder is opened where it lies *)
Open ==
  /\ pc = "park" /\ ~Movable
  /\ loose' = loose \cup {n}
  /\ UNCHANGED <<pc, at, disk, done, kept, mine, stops, refusals, told, unshut, returned>>

(* swapIn, its first rename; for the database, the first rename of DbService.replaceWith *)
Park ==
  /\ pc = "park" /\ Movable /\ pc' = "move"
  /\ live' = [live EXCEPT ![n] = "none"]
  /\ parked' = [parked EXCEPT ![n] = live[n]]
  /\ UNCHANGED <<at, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

(* swapIn, its second rename; for the database, the second one of replaceWith *)
Move ==
  /\ pc = "move"
  /\ live' = [live EXCEPT ![n] = staged[n]]
  /\ staged' = [staged EXCEPT ![n] = "none"]
  /\ parked' = IF n = "database" /\ ~KeepsDatabase THEN [parked EXCEPT ![n] = "none"] ELSE parked
  /\ IF at < Len(Order) THEN pc' = "park" /\ at' = at + 1 ELSE pc' = "forget" /\ at' = at
  /\ UNCHANGED <<spare, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

(* removeRestorePlan, the last step of installDatabase *)
Forget ==
  /\ pc = "forget" /\ pc' = "tidy staged" /\ plan' = FALSE /\ done' = TRUE
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, kept, mine, stops, refusals, told, modes, rest>>

(* Any of those fails: the restore undoes itself, with what it has in memory *)
Fails ==
  /\ pc \in {"park", "move", "forget"} /\ refusals < Refusals
  /\ pc' = "own away" /\ refusals' = refusals + 1
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, plan, done, kept, mine, stops, told, modes, rest>>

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
  /\ UNCHANGED <<at, parked, spare, newer, plan, done, mine, stops, told, modes, rest>>

(* runUndo, the inverse of the first rename; it goes on after a step that failed. A folder that could not go away
   fails it again, without the disk refusing anything. *)
OwnBack ==
  /\ pc = "own back"
  /\ IF at > 1 THEN pc' = "own away" /\ at' = at - 1 ELSE pc' = "own shut" /\ at' = at
  /\ \/ /\ parked[n] # "none" /\ Movable
        /\ live' = [live EXCEPT ![n] = parked[n]] /\ parked' = [parked EXCEPT ![n] = "none"]
        /\ Returns
        /\ UNCHANGED <<kept, refusals>>
     \/ /\ parked[n] # "none" /\ refusals < Refusals
        /\ refusals' = refusals + 1 /\ kept' = TRUE
        /\ UNCHANGED <<live, parked, returned>>
     \/ /\ parked[n] # "none" /\ live[n] = "new" /\ n # "database"
        /\ kept' = TRUE
        /\ UNCHANGED <<live, parked, refusals, returned>>
     \/ /\ parked[n] = "none"
        /\ UNCHANGED <<live, parked, kept, refusals, returned>>
  /\ UNCHANGED <<staged, spare, newer, plan, done, mine, stops, told, loose, unshut, rest>>

(* giveOldModes after runUndo, also when one of its steps failed. A mode that the disk refuses ends nothing. *)
OwnShut ==
  /\ pc = "own shut"
  /\ IF at < Len(Order) THEN pc' = pc /\ at' = at + 1 ELSE pc' = "own forget" /\ at' = at
  /\ \/ /\ Closes /\ loose' = loose \ {n}
        /\ UNCHANGED <<refusals, unshut>>
     \/ /\ Closes /\ refusals < Refusals
        /\ refusals' = refusals + 1 /\ unshut' = unshut \cup {n}
        /\ UNCHANGED loose
     \/ /\ ~Closes
        /\ UNCHANGED <<refusals, loose, unshut>>
  /\ UNCHANGED <<disk, done, kept, mine, stops, told, returned>>

(* removeRestorePlan after that. When the disk refuses it, both folders stay. *)
OwnForget ==
  /\ pc = "own forget"
  /\ \/ /\ pc' = "tidy staged" /\ plan' = IF ForgetsAfterOwnUndo THEN FALSE ELSE plan
        /\ UNCHANGED refusals
     \/ /\ refusals < Refusals /\ refusals' = refusals + 1
        /\ pc' \in IF PlanBeforeCopy THEN Stuck ELSE {"tidy staged"}
        /\ UNCHANGED plan
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, done, kept, mine, stops, told, modes, rest>>

(* markOpenDesktop: the undo file is still there and the desktop goes on. A mark that the disk refuses ends nothing. *)
OwnMark ==
  /\ pc = "own mark" /\ pc' = "open"
  /\ \/ mark' = Marks /\ UNCHANGED refusals
     \/ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED mark
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, log, plan, done, kept, mine, stops, told, modes>>

(* applyUpload's `finally` *)
TidyStaged ==
  /\ pc = "tidy staged" /\ pc' = "tidy parked"
  /\ staged' = [i \in Items |-> "none"] /\ spare' = {}
  /\ UNCHANGED <<at, live, parked, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

TidyParked ==
  /\ pc = "tidy parked" /\ pc' = "open"
  /\ parked' = IF kept THEN parked ELSE [i \in Items |-> "none"]
  /\ UNCHANGED <<at, live, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

------------------------------------------------------------------------------
(* A stop, and the start after it: DbService.onModuleInit, then BackupService.onApplicationBootstrap *)

Stop ==
  /\ pc # "off" /\ stops < Stops
  /\ pc' = "off" /\ stops' = stops + 1 /\ word' = FALSE /\ returned' = {}
  /\ cut' = (cut \/ (plan /\ pc \notin {"open", "closed"}))
  /\ UNCHANGED <<at, disk, done, kept, mine, refusals, notice, owed, loose, unshut>>

Start ==
  /\ pc = "off"
  /\ IF plan THEN pc' = "undo" /\ at' = Len(Order) ELSE pc' = "sweep" /\ at' = 1
  /\ UNCHANGED <<disk, done, kept, mine, stops, refusals, told, modes>>

(* What the undo does at the entry it is at, from what lies on the disk *)
TakesAway == IF n = "database" THEN parked[n] # "none" /\ mark /\ (live[n] # "none" \/ log = "beside")
             ELSE IF parked[n] # "none" THEN live[n] # "none"
             ELSE n \notin HadOld /\ staged[n] = "none" /\ live[n] # "none"
PutsBack == ~TakesAway /\ parked[n] # "none"

(* hasChanged: what the disk says about the backup's entry. The restore and the server write in `system` themselves. *)
Changed == n # "system" /\ live[n] # "new"
Keeps == mark \/ (AsksDisk /\ Changed)

(* leaveNotice, right before the first move. Without the mark it comes also when nothing is left to move, because a stop
   may have come after the last move. With it the desktop went on, and the restore told itself how it ended. *)
Tells == ~word /\ (~mark \/ ~TellsTruth \/ TakesAway \/ PutsBack)
Moves == ~(TellsFirst /\ Tells)

(* A disk that takes no new file doesn't end the undo. This start has the word in memory. *)
Tell ==
  /\ word' = TRUE
  /\ \/ notice' = LeavesNotice /\ owed' = "yes" /\ UNCHANGED refusals
     \/ /\ refusals < Refusals /\ refusals' = refusals + 1
        /\ owed' = IF notice THEN "yes" ELSE "here"
        /\ UNCHANGED notice
  /\ UNCHANGED cut

UndoTell ==
  /\ pc = "undo" /\ at > 0 /\ ~Moves /\ Tell
  /\ UNCHANGED <<pc, at, disk, done, kept, mine, stops, modes>>

(* What a move by a start means for the notice *)
Owes ==
  /\ owed' = (IF owed = "here" THEN "here" ELSE "yes") /\ cut' = TRUE /\ word' = TRUE
  /\ UNCHANGED notice

(* undoRestore: the live entry goes to the staging folder. It goes to the rollback folder when the staged copy is back
   there already, because then it is somebody's new work or a closed start's log, and when Keeps says so. *)
UndoAway ==
  /\ pc = "undo" /\ at > 0 /\ Moves /\ TakesAway /\ n # "database" /\ Owes
  /\ live' = [live EXCEPT ![n] = "none"]
  /\ \/ staged[n] = "none" /\ ~Keeps /\ staged' = [staged EXCEPT ![n] = live[n]] /\ UNCHANGED <<spare, newer>>
     \/ (IF staged[n] = "none" THEN Keeps ELSE KeepsNewer) /\ newer' = newer \cup {live[n]} /\ UNCHANGED <<staged, spare>>
     \/ staged[n] # "none" /\ ~KeepsNewer /\ spare' = spare \cup {live[n]} /\ UNCHANGED <<staged, newer>>
  /\ UNCHANGED <<pc, at, parked, plan, done, kept, mine, stops, refusals, modes, rest>>

(* setDatabaseAside: with the mark, first the backup's database and then its log *)
UndoAside ==
  /\ pc = "undo" /\ at > 0 /\ Moves /\ TakesAway /\ n = "database" /\ Owes
  /\ IF live[n] # "none"
     THEN live' = [live EXCEPT ![n] = "none"] /\ newer' = newer \cup {live[n]} /\ UNCHANGED log
     ELSE log' = "aside" /\ UNCHANGED <<live, newer>>
  /\ UNCHANGED <<pc, at, parked, staged, spare, plan, mark, done, kept, mine, stops, refusals, modes>>

(* undoRestore: the old one goes back. The database goes over the new one, whose log is deleted first. *)
UndoBack ==
  /\ pc = "undo" /\ at > 0 /\ Moves /\ PutsBack /\ Movable /\ Returns /\ Owes
  /\ spare' = spare \cup (IF n = "database" /\ (live[n] = "changed" \/ log = "beside") THEN {"changed"} ELSE {})
  /\ log' = IF n = "database" /\ log = "beside" THEN "none" ELSE log
  /\ live' = [live EXCEPT ![n] = parked[n]] /\ parked' = [parked EXCEPT ![n] = "none"]
  /\ at' = at - 1
  /\ UNCHANGED <<pc, staged, newer, plan, mark, done, kept, mine, stops, refusals, loose, unshut>>

UndoNothing ==
  /\ pc = "undo" /\ at > 0 /\ Moves /\ ~TakesAway /\ ~PutsBack
  /\ at' = at - 1
  /\ UNCHANGED <<pc, disk, done, kept, mine, stops, refusals, told, modes>>

(* giveOldModes: every old folder in its place gets its mode, whether this start moved it or found it there *)
UndoShut ==
  /\ \/ pc = "undo" /\ at = 0 /\ pc' = "undo shut" /\ at' = 1 /\ UNCHANGED loose
     \/ /\ pc = "undo shut"
        /\ IF at < Len(Order) THEN pc' = pc /\ at' = at + 1 ELSE pc' = "undo end" /\ at' = at
        /\ loose' = IF Closes THEN loose \ {n} ELSE loose
  /\ UNCHANGED <<disk, done, kept, mine, stops, refusals, told, unshut, returned>>

(* Only where TellsFirst is FALSE: the notice comes after the moves *)
UndoTellLate ==
  /\ pc = "undo end" /\ ~TellsFirst /\ pc' = "undo forget"
  /\ IF word \/ ~mark \/ ~TellsTruth THEN Tell ELSE UNCHANGED <<told, refusals>>
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, modes>>

(* removeRestorePlan at the end of undoRestore *)
UndoForget ==
  /\ pc = "undo forget" \/ (pc = "undo end" /\ TellsFirst)
  /\ pc' = "undo unmark" /\ at' = 1 /\ plan' = FALSE
  /\ UNCHANGED <<live, parked, staged, spare, newer, done, kept, mine, stops, refusals, told, modes, rest>>

(* dropUnusedRollback, the last step of undoRestore. A mark that stays alone does nothing. *)
UndoUnmark ==
  /\ pc = "undo unmark" /\ pc' = "sweep"
  /\ \/ mark' = FALSE /\ UNCHANGED refusals
     \/ mark /\ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED mark
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, log, plan, done, kept, mine, stops, told, modes>>

(* A refused step ends the undo there, and the desktop stays closed *)
UndoRefused ==
  /\ refusals < Refusals
  /\ \/ pc = "undo forget" \/ (pc = "undo end" /\ TellsFirst) \/ (pc = "undo shut" /\ Closes)
     \/ pc = "undo" /\ at > 0 /\ Moves /\ (TakesAway \/ PutsBack)
  /\ pc' = "closed" /\ at' = 1 /\ refusals' = refusals + 1
  /\ UNCHANGED <<disk, done, kept, mine, stops, told, modes>>

(* LogService.onModuleInit makes its folder also when the desktop stays closed *)
LogFolder ==
  /\ pc = "closed" /\ live["system"] = "none"
  /\ live' = [live EXCEPT !["system"] = "log"]
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

(* Somebody writes in the home while no desktop is open, from outside the container say: in a free place, inside an
   entry of the backup, or in one made anew in its place *)
Writes(i) ==
  /\ pc \in {"off", "closed"} /\ i # "database"
  /\ \/ live[i] = "none" /\ live' = [live EXCEPT ![i] = "mine"]
     \/ live[i] = "new" /\ i # "system" /\ \E work \in {"changed", "mine"} : live' = [live EXCEPT ![i] = work]
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

(* Somebody deletes an entry of the staged copy by hand *)
Deletes(i) ==
  /\ ByHand /\ pc \in {"off", "closed", "open"} /\ i \notin {"system", "database"} /\ staged[i] = "new"
  /\ staged' = [staged EXCEPT ![i] = "none"]
  /\ UNCHANGED <<pc, at, live, parked, spare, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

(* onApplicationBootstrap takes the word from the file, and deletes the staged copy unless an undo file is there *)
Sweep ==
  /\ pc = "sweep" /\ pc' = "open"
  /\ staged' = [i \in Items |-> "none"] /\ spare' = {} /\ word' = (word \/ notice)
  /\ UNCHANGED <<at, live, parked, newer, plan, done, kept, mine, stops, refusals, notice, owed, cut, modes, rest>>

------------------------------------------------------------------------------
(* The person works on: a new entry, a change in one that the backup brought, or a new one in its place. In the
   backup's database a change is in its log. *)
Works(i) ==
  /\ pc = "open"
  /\ \/ live[i] = "none" /\ i # "database" /\ live' = [live EXCEPT ![i] = "mine"] /\ UNCHANGED log
     \/ live[i] = "new" /\ i # "database" /\ UNCHANGED log
        /\ \E work \in {"changed", "mine"} : live' = [live EXCEPT ![i] = work]
     \/ live[i] = "new" /\ i = "database" /\ live' = [live EXCEPT ![i] = "changed"] /\ log' = "beside"
  /\ mine' = mine \cup {i}
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, mark, done, kept, stops, refusals, told, modes>>

(* claimNotice: the first one who asks is told. When the file can't go, the next start has the word once more. *)
Asks ==
  /\ pc = "open" /\ word
  /\ word' = FALSE /\ owed' = "no"
  /\ \/ notice' = FALSE /\ UNCHANGED refusals
     \/ notice /\ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED notice
  /\ UNCHANGED <<pc, at, disk, done, kept, mine, stops, cut, modes>>

Rests == pc \in {"open", "closed"} /\ UNCHANGED vars

Next ==
  \/ WritePlan \/ Open \/ Park \/ Move \/ Forget \/ Fails
  \/ OwnAway \/ OwnBack \/ OwnShut \/ OwnForget \/ OwnMark \/ TidyStaged \/ TidyParked
  \/ Stop \/ Start \/ UndoAway \/ UndoAside \/ UndoBack \/ UndoNothing \/ UndoShut \/ UndoTell \/ UndoForget
  \/ UndoTellLate
  \/ UndoUnmark \/ UndoRefused \/ LogFolder \/ Sweep
  \/ \E i \in Items : Works(i) \/ Writes(i) \/ Deletes(i)
  \/ Asks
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

(* Nothing that the person or a closed start made, or changed in what the backup brought, is in a folder that a start
   deletes, and no old database went over it *)
NewWorkKept == \A i \in Items : {"mine", "log", "changed"} \cap (spare \cup {staged[i]}) = {}

(* As long as nobody was told that a restore was undone, every open desktop has the word *)
NoticeWaits == pc = "open" /\ owed = "yes" => word

(* The notice comes only when a restore was cut short or a start moved something back *)
NoticeTrue == pc = "open" /\ word => cut

(* An open desktop after an undone restore has every old folder with its old mode, but for one that could not go
   back, or whose mode the disk refused when the restore undid itself *)
ModesBack == pc = "open" /\ ~done => \A i \in loose : live[i] # "old" \/ i \in unshut
=============================================================================
