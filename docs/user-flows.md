# User flows

What a person meets on the way through the five things this desktop is for, and what happens when something goes wrong.
The words are the ones on the screen. Each chart comes from a small model that a checker ran through every order of its
steps, and was read from the code at commit `7c2ae9ab`.

## Sign in and get the desktop

```mermaid
stateDiagram-v2
  classDef blue fill:#c9dcf4,color:#1f2328
  classDef teal fill:#bfe3df,color:#1f2328
  classDef yellow fill:#f6e3a1,color:#1f2328
  state "Legend" as legend {
    lg0: Signed in
    lg1: Your windows wait
    lg2: No desktop
  }
  class lg0 teal
  class lg1 yellow
  class lg2 blue
  s0: Starting up#8230;
  s1: Set up this machine
  s2: Sign in
  s3: Reading your settings
  s4: Sign in, with the reason under the password
  s5: Your settings didn't load. Trying again#8230;
  s6: The desktop
  s7: Sign in, over your open windows
  s8: Sign in, over your open windows, with the reason
  [*] --> s0
  s0 --> s1: nobody has set it up yet
  s0 --> s2: you are not signed in
  s0 --> s3: you are signed in already
  s1 --> s3: you press Set up and sign in
  s2 --> s3: the password is right
  s2 --> s4: the password is wrong
  s3 --> s5: they can't be read, twice
  s3 --> s6: your settings are read
  s4 --> s3: the password is right
  s5 --> s6: your settings are read
  s6 --> s2: you log off
  s6 --> s7: your session ends
  s7 --> s6: the password is right
  s7 --> s8: the password is wrong
  s8 --> s6: the password is right
  class s0 blue
  class s1 blue
  class s2 blue
  class s3 blue
  class s4 blue
  class s5 blue
  class s6 teal
  class s7 yellow
  class s8 yellow
```

Your windows wait under the sign-in when a session ends: nothing in them is lost. A log off closes them.

Left out: the screen you cover yourself (`Screen covered`), the pause after too many wrong passwords, and a server that
doesn't answer.

## Reload the page with a Terminal open

```mermaid
stateDiagram-v2
  classDef orange fill:#f5cfa8,color:#1f2328
  classDef teal fill:#bfe3df,color:#1f2328
  classDef yellow fill:#f6e3a1,color:#1f2328
  state "Legend" as legend {
    lg0: A page shows it
    lg1: It waits for a page
    lg2: The shell has ended
  }
  class lg0 teal
  class lg1 yellow
  class lg2 orange
  s0: The Terminal shows your shell
  s1: The shell and its jobs have ended
  s2: Shell exited.
  s3: No page shows the shell. It runs on
  s4: The connection hangs
  s5: A second tab asks for the shell
  s6: The shell has ended
  s7: A new shell. Its first line says that the previous one had ended
  s8: The page asks for its shell again
  s9: Two tabs, each with a shell of its own
  [*] --> s0
  s0 --> s1: you log off or close the window
  s0 --> s2: you type exit
  s0 --> s3: you reload the page or close the tab
  s0 --> s4: the network goes away
  s0 --> s5: you duplicate the tab
  s2 --> s7: you press Reconnect
  s3 --> s0: the page or a new tab is back within 24 hours, with the last output
  s3 --> s6: 24 hours pass
  s4 --> s8: the page is back on another network
  s5 --> s9: the first tab answers: open in another tab#59; starting a new one
  s6 --> s7: the page is back later
  s8 --> s0: the old connection is silent for 2 seconds
  class s0 teal
  class s1 orange
  class s2 orange
  class s3 yellow
  class s4 yellow
  class s5 teal
  class s6 orange
  class s7 orange
  class s8 yellow
  class s9 teal
```

The 24 hours are the server's `DESKTOP_KEEP_HOURS`. With 0, the shell waits 30 seconds.

Left out: a session that ends, a server that restarts (it ends every shell), a full server that ends the desktop left the
longest ago, and a job started with `nohup`, which survives a closed window but not a log off. A new tab goes on with the
desktop that was left last, its Terminals too.

What several tabs can do at once is checked by [verify-terminal-sessions](../.claude/skills/verify-terminal-sessions/SKILL.md).

## Install an app and remove it

```mermaid
stateDiagram-v2
  classDef blue fill:#c9dcf4,color:#1f2328
  classDef orange fill:#f5cfa8,color:#1f2328
  classDef teal fill:#bfe3df,color:#1f2328
  classDef yellow fill:#f6e3a1,color:#1f2328
  state "Legend" as legend {
    lg0: Removing
    lg1: Installing
    lg2: Not installed
    lg3: Installed
  }
  class lg0 orange
  class lg1 yellow
  class lg2 blue
  class lg3 teal
  s0: Not installed
  s1: Waiting for another install#8230;
  s2: Downloading the source#8230;
  s3: Building#8230;
  s4: Install failed, with Log
  s5: Installed: Open, Log, Uninstall
  s6: Uninstall it? The box Also remove its data is empty
  s7: Not installed. Its settings and data are still there
  s8: Its data could not be removed, so it is still installed
  [*] --> s0
  s0 --> s1: you press Install
  s1 --> s2: its turn comes
  s2 --> s3: the source is here
  s2 --> s4: it fails
  s3 --> s4: it fails
  s3 --> s5: it is built
  s4 --> s0: you press Clear
  s4 --> s1: you press it again
  s5 --> s6: you press Uninstall
  s5 --> s1: you press Update
  s6 --> s0: you press Uninstall, the box ticked
  s6 --> s5: you press Cancel
  s6 --> s7: you press Uninstall, the box empty
  s6 --> s8: its data can't be removed
  s7 --> s1: you press Install
  s8 --> s5: the row stays as it was
  class s0 blue
  class s1 yellow
  class s2 yellow
  class s3 yellow
  class s4 yellow
  class s5 teal
  class s6 orange
  class s7 blue
  class s8 orange
```

An update that fails leaves the version that was there. Its row says why, until an install works or you press `Dismiss`.
`Clear` is on the row of an app that was never installed. A server that restarts during an install ends it, and the row
says so: "Install failed: The server restarted before this was installed. Install it again."

Left out: an app from a URL (its check, and the question whether you trust it), and an app that is no longer in the catalog.

What an install and an uninstall at the same moment do is checked by
[verify-app-installs](../.claude/skills/verify-app-installs/SKILL.md), which also lists what still goes wrong there.

## Open a file, change it, save it

```mermaid
stateDiagram-v2
  classDef blue fill:#c9dcf4,color:#1f2328
  classDef teal fill:#bfe3df,color:#1f2328
  classDef yellow fill:#f6e3a1,color:#1f2328
  state "Legend" as legend {
    lg0: Closed
    lg1: Not saved
    lg2: Saved
  }
  class lg0 blue
  class lg1 yellow
  class lg2 teal
  s0: The file, saved
  s1: Closed
  s2: The text has changes: a dot after the name
  s3: Do you want to save changes?
  s4: The text has changes, with the reason why it was not saved
  s5: It changed on disk since you opened it
  [*] --> s0
  s0 --> s1: you close it
  s0 --> s2: you type
  s2 --> s3: you close it
  s2 --> s4: the save fails
  s2 --> s0: you save
  s3 --> s1: you press Don't Save or you press Save
  s3 --> s2: you press Cancel
  s4 --> s0: you save
  s2 --> s5: you save [another program changed the file]
  s3 --> s5: you press Save [another program changed the file]
  s5 --> s2: you press Cancel
  s5 --> s0: you press Overwrite, and your text wins or you press Reload from disk, and your changes go
  class s0 teal
  class s1 blue
  class s2 yellow
  class s3 yellow
  class s4 yellow
  class s5 yellow
```

The chart is Notepad's. Code Editor asks the same questions.

Left out: a new note, whose first save asks for a name and a folder, a file that is too large or read-only, and the draft
that brings unsaved text back after the page was closed.

## Make a backup and restore it

```mermaid
stateDiagram-v2
  classDef blue fill:#c9dcf4,color:#1f2328
  classDef orange fill:#f5cfa8,color:#1f2328
  classDef teal fill:#bfe3df,color:#1f2328
  state "Legend" as legend {
    lg0: In between
    lg1: The backup's files
    lg2: Your files
  }
  class lg0 orange
  class lg1 teal
  class lg2 blue
  s0: Settings, Backup
  s1: You have the backup's file
  s2: The file is uploaded and checked
  s3: Cannot restore, with the reason
  s4: These will be replaced: type RESTORE
  s5: The restore runs
  s6: Restore complete. The desktop reloads
  s7: Restore failed. Your files are as they were
  s8: The server doesn't answer
  s9: The desktop: A restore was interrupted. Your files are as they were
  s10: The desktop, as the backup had it
  [*] --> s0
  s0 --> s1: you press Download backup
  s1 --> s2: you choose a backup file
  s2 --> s3: it is no backup, or a damaged one
  s2 --> s4: it can be restored
  s3 --> s2: you choose a backup file
  s4 --> s5: you type RESTORE and press Restore
  s5 --> s6: every file is in its place
  s5 --> s7: a step fails
  s5 --> s8: the server stops in the middle
  s6 --> s10: you sign in with the backup's password
  s7 --> s2: you choose the file again
  s7 --> s5: you type RESTORE again [the upload is still there]
  s8 --> s9: it starts again, and you sign in
  class s0 blue
  class s1 blue
  class s2 blue
  class s3 blue
  class s4 blue
  class s5 orange
  class s6 teal
  class s7 blue
  class s8 orange
  class s9 blue
  class s10 teal
```

Left out: a full disk, a connection that is cut while the restore runs on, and the rare restore that failed and could not
put some files back. The desktop then names the folder they are in.

Every order in which a restore can be cut off is checked by [verify-restore](../.claude/skills/verify-restore/SKILL.md).
[backup.md](backup.md) says what a backup holds.
