------------------------------ MODULE Restore ------------------------------
(* One restore of a backup, from the undo file to the last delete, and what a start does after a stop: it undoes a
   restore that isn't done, and finishes one that is.

   Every action is one change on the disk, so a stop can come after each of them. The comment over an action
   names its function. The process may stop `Stops` times and the disk may refuse `Refusals` changes. *)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
  DatabaseBeside,       \* TRUE: the database lies in no entry that the backup brings
  Stops,
  Refusals,
  ByHand,               \* TRUE: somebody also deletes an entry of the staged copy by hand
  WritesPlan,           \* the seventeen rules of the code, TRUE as it is: the undo file comes before the first move,
  KeepsDatabase,        \* the old database stays until the undo file goes,
  PlanBeforeCopy,       \* the staged copy stays as long as the undo file is there,
  ForgetsAfterOwnUndo,  \* the restore's own undo ends without the file, also when a step failed,
  KeepsNewer,           \* an undo puts what lies in an old entry's place beside the old files,
  LeavesNotice,         \* it leaves a file in the home that says the person has to be told,
  ShutsEvery,           \* it gives a read-only folder its mode back also where it moved nothing,
  Marks,                \* a mark beside the undo file says that the desktop went on, and an undo with it keeps all,
  AsksDisk,             \* one without it keeps what changed since the undo file was written,
  TellsFirst,           \* the notice is there before a start moves anything,
  TellsTruth,           \* an undo with the mark that has nothing to move leaves none,
  RenamesPlan,          \* the undo file of a restore that is done becomes the done file, until nothing is left to do,
  MarksDone,            \* a done file that can't go gets the mark beside it,
  KeepsWord,            \* the rollback folder has a file that says that nobody was told yet what could not go back,
  DropsNotice,          \* a restore that is done takes the notice of an earlier undo away,
  TellsBoth,            \* of two words that wait, neither takes the other's place,
  AnswersFirst          \* and the file of a word goes when the answer with it has left, not before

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
  doneFile,             \* the done file is there: the undo file under its other name
  mark,                 \* and the mark
  done,                 \* the restore counts as done
  kept,                 \* some old files could not go back, in the restore or in the start that finished it
  mine,                 \* what the person made or changed since the desktop opened again
  notice,               \* the empty file is there that says an undone restore has to be told
  word,                 \* the running desktop has the word about it for the first one who asks
  owed,                 \* nobody was told yet; "here" when only the start that did the undo can do it
  cut,                  \* a stop came before the restore told how it ended, or a start moved something back
  stale,                \* the disk refused to take that file away once the restore was done
  keptFile,             \* the empty file in the rollback folder that says that nobody was told about `kept` yet
  keptWord,             \* the running desktop has the word about it for whoever asks
  keptOwed,             \* nobody was told yet; "here" when only this process can do it
  loose,                \* the old read-only folders that are open now, wherever they lie
  unshut,               \* those that the restore's own undo could not close: the log names them
  returned,             \* what this process moved back; it counts only where ShutsEvery is FALSE
  only,                 \* a file that only the old `letters` have: "within" them, "back" in the home or "lost"
  ajar,                 \* the backup's read-only folders are open, as the staged copy has them
  said,                 \* the log says that the disk refused one of them its mode
  wiped,                \* what the person deleted of the backup since the restore was done
  stops, refusals

undone == <<notice, word, owed, cut, stale>>
heard == <<keptFile, keptWord, keptOwed>>
told == <<undone, heard>>
modes == <<loose, unshut, returned>>
after == <<doneFile, only, ajar, said, wiped>>
rest == <<log, mark, after>>
vars == <<pc, at, live, parked, staged, spare, newer, plan, done, kept, mine, told, modes, rest, stops, refusals>>
disk == <<live, parked, staged, spare, newer, plan, rest>>

Init ==
  /\ pc = "plan" /\ at = 1
  /\ live = [i \in Items |-> IF i \in HadOld THEN "old" ELSE "none"]
  /\ parked = [i \in Items |-> "none"]
  /\ staged = [i \in Items |-> "new"]
  /\ spare = {} /\ newer = {} /\ log = "none" /\ plan = FALSE /\ mark = FALSE /\ done = FALSE /\ kept = FALSE /\ mine = {}
  \* Maybe an earlier restore was undone, and the desktop that is open now has not asked since.
  /\ notice \in BOOLEAN /\ word = notice /\ owed = (IF notice THEN "yes" ELSE "no") /\ cut = notice /\ stale = FALSE
  /\ keptFile = FALSE /\ keptWord = FALSE /\ keptOwed = "no"
  /\ loose = {} /\ unshut = {} /\ returned = {}
  /\ doneFile = FALSE /\ only = "within" /\ ajar = TRUE /\ said = FALSE /\ wiped = {}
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

(* markRestoreDone: from here on the restore is done, and no start undoes it *)
Forget ==
  /\ pc = "forget" /\ pc' = "drop notice" /\ plan' = FALSE /\ doneFile' = RenamesPlan /\ done' = TRUE
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, kept, mine, stops, refusals, told, modes>>
  /\ UNCHANGED <<log, mark, only, ajar, said, wiped>>

(* markRestoreDone, when the folder can't be written out after the renaming: the file gets its old name again, and the
   restore undoes itself *)
Unforget ==
  /\ pc = "drop notice" /\ stops = 0 /\ doneFile /\ refusals < Refusals
  /\ pc' = "own away" /\ plan' = TRUE /\ doneFile' = FALSE /\ done' = FALSE /\ refusals' = refusals + 1
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, kept, mine, stops, told, modes>>
  /\ UNCHANGED <<log, mark, only, ajar, said, wiped>>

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
  /\ IF at < Len(Order) THEN pc' = pc /\ at' = at + 1 ELSE pc' = "own word" /\ at' = at
  /\ \/ /\ Closes /\ loose' = loose \ {n}
        /\ UNCHANGED <<refusals, unshut>>
     \/ /\ Closes /\ refusals < Refusals
        /\ refusals' = refusals + 1 /\ unshut' = unshut \cup {n}
        /\ UNCHANGED loose
     \/ /\ ~Closes
        /\ UNCHANGED <<refusals, loose, unshut>>
  /\ UNCHANGED <<disk, done, kept, mine, stops, told, returned>>

(* leaveKeptWord: from here on every start has the word, until somebody was told. A file of an earlier start goes when all
   is back by now. The disk may refuse both. Then a start has the word in memory. *)
LeavesWord ==
  /\ \/ /\ keptFile' = (kept /\ KeepsWord) /\ keptOwed' = IF kept THEN "yes" ELSE "no"
        /\ UNCHANGED refusals
     \/ /\ keptFile # (kept /\ KeepsWord) /\ refusals < Refusals /\ refusals' = refusals + 1
        /\ keptOwed' = IF kept THEN "here" ELSE "no"
        /\ UNCHANGED keptFile
  /\ keptWord' = (kept /\ stops > 0)
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, undone, modes>>

OwnWord == pc = "own word" /\ pc' = "own forget" /\ LeavesWord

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
  /\ pc = "own mark" /\ pc' = "answer"
  /\ \/ mark' = Marks /\ UNCHANGED refusals
     \/ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED mark
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, log, plan, done, kept, mine, stops, told, modes, after>>

(* The restore is done, so the word that an earlier one was undone is no longer true: "your files are as they were". The
   disk may refuse to delete its file, and then the next start has it once more. *)
DropNotice ==
  /\ pc = "drop notice" /\ pc' = "put newer"
  /\ \/ ~DropsNotice /\ UNCHANGED <<notice, word, owed, stale, refusals>>
     \/ DropsNotice /\ notice' = FALSE /\ word' = FALSE /\ owed' = "no" /\ UNCHANGED <<stale, refusals>>
     \/ /\ DropsNotice /\ notice /\ refusals < Refusals /\ refusals' = refusals + 1
        /\ word' = FALSE /\ owed' = "no" /\ stale' = TRUE
        /\ UNCHANGED notice
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, cut, heard, modes>>

(* finishRestore, in the restore and in a start that finds the done file. Its last step is another one in each. *)
Finished == IF stops = 0 THEN "tidy staged" ELSE "sweep"

(* putBackNewer: whatever has no place in the home comes back from the old files. That is what only they had, and the old
   version of anything that is not in the home any more. *)
Misses(i) == i # "database" /\ parked[i] = "old" /\ live[i] = "none"

PutNewer ==
  /\ pc = "put newer" /\ only = "within" /\ parked["letters"] = "old" /\ only' = "back"
  /\ UNCHANGED <<pc, at, live, parked, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes>>
  /\ UNCHANGED <<log, mark, doneFile, ajar, said, wiped>>

PutOld(i) ==
  /\ pc = "put newer" /\ Misses(i)
  /\ live' = [live EXCEPT ![i] = "old"] /\ parked' = [parked EXCEPT ![i] = "none"]
  /\ only' = IF i = "letters" THEN "back" ELSE only
  /\ UNCHANGED <<pc, at, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes>>
  /\ UNCHANGED <<log, mark, doneFile, ajar, said, wiped>>

(* It ends when nothing is left, or with files that the disk refused to move *)
PutEnd ==
  /\ pc = "put newer" /\ pc' = "leave word"
  /\ \/ only # "within" /\ (\A i \in Items : ~Misses(i)) /\ UNCHANGED <<kept, refusals>>
     \/ refusals < Refusals /\ refusals' = refusals + 1 /\ kept' = TRUE
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, plan, done, mine, stops, told, modes, rest>>

(* The first step of finishRestore *)
LeaveWord == pc = "leave word" /\ pc' = "shut new" /\ LeavesWord

(* The modes of the backup's read-only folders. The log names one that the disk refuses. *)
ShutNew ==
  /\ pc = "shut new" /\ pc' = "drop old"
  /\ \/ ajar' = FALSE /\ UNCHANGED <<said, refusals>>
     \/ refusals < Refusals /\ refusals' = refusals + 1 /\ said' = TRUE /\ UNCHANGED ajar
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, plan, done, kept, mine, stops, told, modes>>
  /\ UNCHANGED <<log, mark, doneFile, only, wiped>>

(* discardOldFiles: they go before the done file, so that a stop between the two leaves nothing behind. The log's line
   comes before that. *)
DropOld ==
  /\ pc = "drop old" /\ pc' = "forget done"
  /\ \/ /\ ~kept
        /\ parked' = [i \in Items |-> "none"] /\ only' = IF only = "within" THEN "lost" ELSE only
        /\ UNCHANGED refusals
     \/ /\ ~kept /\ refusals < Refusals /\ refusals' = refusals + 1
        /\ UNCHANGED <<parked, only>>
     \/ kept /\ UNCHANGED <<parked, only, refusals>>
  /\ UNCHANGED <<at, live, staged, spare, newer, plan, done, kept, mine, stops, told, modes>>
  /\ UNCHANGED <<log, mark, doneFile, ajar, said, wiped>>

(* removeDoneFile *)
ForgetDone ==
  /\ pc = "forget done"
  /\ \/ doneFile' = FALSE /\ pc' = Finished /\ UNCHANGED refusals
     \/ doneFile /\ refusals < Refusals /\ refusals' = refusals + 1 /\ pc' = "mark done" /\ UNCHANGED doneFile
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, plan, done, kept, mine, stops, told, modes>>
  /\ UNCHANGED <<log, mark, only, ajar, said, wiped>>

(* markOpenDesktop once more: the done file is still there and the desktop goes on *)
MarkDone ==
  /\ pc = "mark done" /\ pc' = Finished
  /\ \/ mark' = MarksDone /\ UNCHANGED refusals
     \/ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED mark
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, log, plan, done, kept, mine, stops, told, modes, after>>

(* applyUpload's `finally`. It leaves the folder of a done file that could not go. *)
TidyStaged ==
  /\ pc = "tidy staged" /\ pc' = "tidy parked"
  /\ staged' = [i \in Items |-> "none"] /\ spare' = {}
  /\ UNCHANGED <<at, live, parked, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

TidyParked ==
  /\ pc = "tidy parked" /\ pc' = "answer"
  /\ parked' = IF kept \/ doneFile THEN parked ELSE [i \in Items |-> "none"]
  /\ UNCHANGED <<at, live, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes, rest>>

(* forgetKeptWord. When the disk refuses it, the next start has the word once more. *)
KeptFileGoes ==
  \/ keptFile' = FALSE /\ UNCHANGED refusals
  \/ keptFile /\ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED keptFile

(* An answer that names the folder leaves, and then the word's file goes. Where AnswersFirst is FALSE it is the other way
   round. *)
TellsKept ==
  \/ AnswersFirst /\ pc' = "forget kept" /\ keptOwed' = "no" /\ UNCHANGED <<keptFile, refusals>>
  \/ ~AnswersFirst /\ pc' = "tell kept" /\ KeptFileGoes /\ UNCHANGED keptOwed

(* apply, once it is over: the page gets the answer, or its request was cut, also when only the answer was lost. Then the
   next desktop has to be told. *)
Answer ==
  /\ pc = "answer"
  /\ \/ ~kept /\ pc' = "open" /\ UNCHANGED <<word, heard, refusals>>
     \/ kept /\ TellsKept /\ UNCHANGED <<word, keptWord>>
     \/ /\ kept /\ pc' = "open" /\ keptWord' = TRUE /\ word' = (word /\ TellsBoth)
        /\ UNCHANGED <<keptFile, keptOwed, refusals>>
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, notice, owed, cut, stale, modes>>

(* settle, for either answer *)
KeptTold ==
  /\ pc' = "open"
  /\ \/ pc = "forget kept" /\ KeptFileGoes /\ UNCHANGED keptOwed
     \/ pc = "tell kept" /\ keptOwed' = "no" /\ UNCHANGED <<keptFile, refusals>>
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, undone, keptWord, modes>>

------------------------------------------------------------------------------
(* A stop, and the start after it: DbService.onModuleInit, then BackupService.onModuleInit and its
   onApplicationBootstrap *)

Stop ==
  /\ pc # "off" /\ stops < Stops
  /\ pc' = "off" /\ stops' = stops + 1 /\ word' = FALSE /\ keptWord' = FALSE /\ returned' = {}
  /\ cut' = (cut \/ (plan /\ pc \notin {"open", "closed", "forget kept", "forget notice"}))
  /\ UNCHANGED <<at, disk, done, kept, mine, refusals, notice, owed, stale, keptFile, keptOwed, loose, unshut>>

(* A start that finishes a restore tries every file again, so what an earlier one kept doesn't count *)
Start ==
  /\ pc = "off"
  /\ IF plan THEN pc' = "undo" /\ at' = Len(Order)
     ELSE at' = 1 /\ pc' = IF ~doneFile THEN "sweep" ELSE IF mark THEN "drop done" ELSE "drop notice"
  /\ kept' = IF doneFile /\ ~mark THEN FALSE ELSE kept
  /\ UNCHANGED <<disk, done, mine, stops, refusals, told, modes>>

(* finishLeftRestore with the mark: the person worked on, so nothing moves and only the two files go *)
DropDone ==
  /\ pc = "drop done"
  /\ \/ doneFile' = FALSE /\ pc' = "drop mark" /\ UNCHANGED refusals
     \/ refusals < Refusals /\ refusals' = refusals + 1 /\ pc' = "sweep" /\ UNCHANGED doneFile
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, plan, done, kept, mine, stops, told, modes>>
  /\ UNCHANGED <<log, mark, only, ajar, said, wiped>>

(* dropUnusedRollback after that. A mark that stays alone does nothing. *)
DropMark ==
  /\ pc = "drop mark" /\ pc' = "sweep"
  /\ \/ mark' = FALSE /\ UNCHANGED refusals
     \/ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED mark
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, log, plan, done, kept, mine, stops, told, modes, after>>

(* What the undo does at the entry it is at, from what lies on the disk *)
TakesAway == IF n = "database" THEN parked[n] # "none" /\ mark /\ (live[n] # "none" \/ log = "beside")
             ELSE IF parked[n] # "none" THEN live[n] # "none"
             ELSE n \notin HadOld /\ staged[n] = "none" /\ live[n] # "none"
PutsBack == ~TakesAway /\ parked[n] # "none"

(* hasChanged: what the disk says about the backup's entry. The restore and the server write in `system` themselves, so only
   its file number tells: whether it is that folder still. *)
Changed == live[n] \notin (IF n = "system" THEN {"new", "changed"} ELSE {"new"})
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
  /\ UNCHANGED <<cut, stale, heard>>

UndoTell ==
  /\ pc = "undo" /\ at > 0 /\ ~Moves /\ Tell
  /\ UNCHANGED <<pc, at, disk, done, kept, mine, stops, modes>>

(* What a move by a start means for the notice *)
Owes ==
  /\ owed' = (IF owed = "here" THEN "here" ELSE "yes") /\ cut' = TRUE /\ word' = TRUE
  /\ UNCHANGED <<notice, stale, heard>>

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
  /\ UNCHANGED <<pc, at, parked, staged, spare, plan, mark, done, kept, mine, stops, refusals, modes, after>>

(* undoRestore: the old one goes back. The database goes over the new one, whose log is deleted first. *)
UndoBack ==
  /\ pc = "undo" /\ at > 0 /\ Moves /\ PutsBack /\ Movable /\ Returns /\ Owes
  /\ spare' = spare \cup (IF n = "database" /\ (live[n] = "changed" \/ log = "beside") THEN {"changed"} ELSE {})
  /\ log' = IF n = "database" /\ log = "beside" THEN "none" ELSE log
  /\ live' = [live EXCEPT ![n] = parked[n]] /\ parked' = [parked EXCEPT ![n] = "none"]
  /\ at' = at - 1
  /\ UNCHANGED <<pc, staged, newer, plan, mark, done, kept, mine, stops, refusals, loose, unshut, after>>

UndoNothing ==
  /\ pc = "undo" /\ at > 0 /\ Moves /\ ~TakesAway /\ ~PutsBack
  /\ at' = at - 1
  /\ UNCHANGED <<pc, disk, done, kept, mine, stops, refusals, told, modes>>

(* giveOldModes: every old folder in its place gets its mode, whether this start moved it or found it there *)
UndoShut ==
  /\ \/ pc = "undo" /\ at = 0 /\ pc' = "undo shut" /\ at' = 1 /\ UNCHANGED loose
     \/ /\ pc = "undo shut"
        /\ IF at < Len(Order) THEN pc' = pc /\ at' = at + 1 ELSE pc' = "undo word" /\ at' = at
        /\ loose' = IF Closes THEN loose \ {n} ELSE loose
  /\ UNCHANGED <<disk, done, kept, mine, stops, refusals, told, unshut, returned>>

(* removeKeptWord: all is back now, whatever the restore's own undo had left *)
UndoWord ==
  /\ pc = "undo word" /\ pc' = "undo end"
  /\ keptFile' = FALSE /\ keptOwed' = "no"
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, refusals, undone, keptWord, modes>>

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
  /\ UNCHANGED <<at, live, parked, staged, spare, newer, log, plan, done, kept, mine, stops, told, modes, after>>

(* A refused step ends the undo there, and the desktop stays closed *)
UndoRefused ==
  /\ refusals < Refusals
  /\ \/ pc = "undo forget" \/ (pc = "undo end" /\ TellsFirst) \/ (pc = "undo shut" /\ Closes)
     \/ pc = "undo word" /\ keptFile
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

(* onApplicationBootstrap takes the words from their files, and deletes the staged copy unless an undo file is there. A
   rollback folder with nothing else in it goes, and nobody has to hear of it. *)
IsEmpty == ~doneFile /\ (\A i \in Items : parked[i] = "none") /\ newer = {} /\ log # "aside"

Sweep ==
  /\ pc = "sweep" /\ pc' = "open"
  /\ staged' = [i \in Items |-> "none"] /\ spare' = {} /\ word' = (word \/ notice)
  /\ keptFile' = (keptFile /\ ~IsEmpty) /\ keptOwed' = IF IsEmpty THEN "no" ELSE keptOwed
  /\ keptWord' = ((keptWord \/ keptFile) /\ ~IsEmpty /\ (TellsBoth \/ ~word'))
  /\ UNCHANGED <<at, live, parked, newer, plan, done, kept, mine, stops, refusals, notice, owed, cut, stale, modes, rest>>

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
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, mark, done, kept, stops, refusals, told, modes, after>>

(* Or deletes something that the backup brought. That is about a restore that is done: after another one the backup's
   entries are not the person's. *)
Wipes(i) ==
  /\ pc = "open" /\ done /\ i \notin {"system", "database"} /\ live[i] = "new"
  /\ live' = [live EXCEPT ![i] = "none"] /\ wiped' = wiped \cup {i}
  /\ UNCHANGED <<pc, at, parked, staged, spare, newer, plan, done, kept, mine, stops, refusals, told, modes>>
  /\ UNCHANGED <<log, mark, doneFile, only, ajar, said>>

(* claimNotice: the first one who asks is told. The word waits again when the answer is lost, as if nobody had asked. When
   the file can't go, the next start has the word once more. *)
NoticeFileGoes ==
  \/ notice' = FALSE /\ UNCHANGED refusals
  \/ notice /\ refusals < Refusals /\ refusals' = refusals + 1 /\ UNCHANGED notice

Asks ==
  /\ pc = "open" /\ word /\ word' = FALSE
  /\ \/ AnswersFirst /\ pc' = "forget notice" /\ owed' = "no" /\ UNCHANGED <<notice, refusals>>
     \/ ~AnswersFirst /\ pc' = "tell notice" /\ NoticeFileGoes /\ UNCHANGED owed
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, cut, stale, heard, modes>>

NoticeTold ==
  /\ pc' = "open"
  /\ \/ pc = "forget notice" /\ NoticeFileGoes /\ UNCHANGED owed
     \/ pc = "tell notice" /\ owed' = "no" /\ UNCHANGED <<notice, refusals>>
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, word, cut, stale, heard, modes>>

AsksKept ==
  /\ pc = "open" /\ keptWord /\ keptWord' = FALSE /\ TellsKept
  /\ UNCHANGED <<at, disk, done, kept, mine, stops, undone, modes>>

Rests == pc \in {"open", "closed"} /\ UNCHANGED vars

Next ==
  \/ WritePlan \/ Open \/ Park \/ Move \/ Forget \/ Unforget \/ Fails
  \/ OwnAway \/ OwnBack \/ OwnShut \/ OwnWord \/ OwnForget \/ OwnMark \/ TidyStaged \/ TidyParked \/ Answer
  \/ DropNotice \/ LeaveWord \/ PutNewer \/ PutEnd \/ ShutNew \/ DropOld \/ ForgetDone \/ MarkDone \/ DropDone \/ DropMark
  \/ Stop \/ Start \/ UndoAway \/ UndoAside \/ UndoBack \/ UndoNothing \/ UndoShut \/ UndoTell \/ UndoForget
  \/ UndoTellLate \/ UndoWord
  \/ UndoUnmark \/ UndoRefused \/ LogFolder \/ Sweep
  \/ \E i \in Items : PutOld(i) \/ Works(i) \/ Wipes(i) \/ Writes(i) \/ Deletes(i)
  \/ Asks \/ AsksKept \/ NoticeTold \/ KeptTold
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

(* No start moves what the person made or changed since, or brings back what they deleted *)
MineStays == /\ \A i \in mine : live[i] \in {"mine", "changed"}
             /\ \A i \in wiped : live[i] # "old"

(* Nothing that the person or a closed start made, or changed in what the backup brought, is in a folder that a start
   deletes, and no old database went over it *)
NewWorkKept == \A i \in Items : {"mine", "log", "changed"} \cap (spare \cup {staged[i]}) = {}

(* As long as nobody was told that a restore was undone, every open desktop has the word *)
NoticeWaits == pc = "open" /\ owed = "yes" => word

(* The notice comes only when a restore was cut short or a start moved something back, and never after one that is done,
   unless the disk refused to delete the file of an earlier one *)
NoticeTrue == pc = "open" /\ word => cut /\ (~done \/ stale)

(* As long as nobody was told that some files could not go back, every open desktop has the word, and with it the folder *)
KeptWaits == pc = "open" /\ keptOwed = "yes" => keptWord

(* And only then *)
KeptTrue == pc = "open" /\ keptWord => kept

(* An open desktop after an undone restore has every old folder with its old mode, but for one that could not go
   back, or whose mode the disk refused when the restore undid itself *)
ModesBack == pc = "open" /\ ~done => \A i \in loose : live[i] # "old" \/ i \in unshut

(* An open desktop after a restore that is done has back what only the old files had, unless something could not go back,
   which KeptWaits is about. The backup's folders are closed, unless the log says that the disk refused a mode. *)
DoneMeansFinished ==
  pc = "open" /\ done => /\ only = "back" \/ (kept /\ only = "within")
                         /\ ~ajar \/ said
=============================================================================
