# Data, backup and a lost password

## Where your data lives

Everything that makes the machine yours lives under `/home/imbatranim` inside a named Docker volume, not in the container's writable layer: your password hash, your notes, your files, installed marketplace apps and the SQLite database (`~/.imbatranim/db.sqlite`). Delete and recreate the container as often as you like; the volume is what persists.

The volume's name depends on how you started the container:

| Started with | Volume |
|---|---|
| `docker compose -f infrastructure/docker-compose.yml up imbatranimos` | `infrastructure_imbatranim-home` |
| `docker run ... -v imbatranim-home:/home/imbatranim ...` | `imbatranim-home` |

`docker volume ls` shows which one you have. The commands below use the Compose name; swap in yours.

## Back up from inside the OS

Use **Settings → Backup**. It works everywhere, including a hosted instance, where there is no host shell to run Docker from.

- **Download backup** streams the home folder as `imbatranim-home-YYYY-MM-DD.tar.gz`. The database goes in as a consistent `VACUUM INTO` snapshot rather than a hot copy. The Trash, the apps' caches, the drafts of text that was never saved, installed marketplace apps and the Browser's encryption key stay behind, also when a link in your home leads to them; after a restore, the Marketplace pane offers to reinstall the apps whose build is missing.
- **Linux apps** installed with Nix are never in a backup. They live outside the home folder, in their own `/nix` volume (`infrastructure_imbatranim-nix` with Compose), and Nix keeps its profiles and caches there too. After restoring onto a new machine, install them again.
- **Choose a backup file…** reads an archive, shows its date and which folders it would replace, and applies it only after you type `RESTORE`. It reads a backup of up to 200,000 files and folders. A backup brings its own settings and the files that programs start with, so restore only one you made yourself, or one from somebody you trust. An archive that holds what a backup leaves out is refused, and the message names it.
- **One at a time:** while a backup or a restore runs, a second one is refused.

What a restore does with your files:

- **A file the backup contains** goes back to how it was, also when you changed it since.
- **Everything else stays where it is:** files and folders you made since, the Trash, and on the same machine the Browser's encryption key and the builds of your marketplace apps.
- **A folder whose place is a file in the backup** goes to the Trash.
- **A file and a folder come back with the mode they had,** the right of the group to write among them.
- **A read-only folder is read-only again** after the restore, with everything in it, also what you put into it since.
- **Links come back as links,** also one to a system file or to a file that is gone. The restore never follows them. A file with two names, as a local `git clone` makes, keeps both.
- **When something can't be put back,** the old files stay in a folder named `.imbatranim-rollback-…` in your home. The message after the restore names it, and so does the Logs app. When nobody saw that message, the next desktop that opens has it, also when the system started again in between. Take out what you need, then delete the folder. The system never deletes it by itself.
- **Names that a restore uses for its own work** (`.imbatranim-rollback-…`, `.imbatranim-restore-…`, `.imbatranim-undo…`) can't come out of an archive into the top of your home folder: Files refuses such an archive and names the entry. In any other folder the names mean nothing, and it unpacks there.
- **The system's own folder** (`.imbatranim`, with the database, the sign-ins and the installed apps) is no place to unpack to either, and nor is the place of the database when you moved it. An archive of a whole home holds that folder, so unpack it into another folder, or choose the entries that you want. Only a restore brings a whole home back. The Trash follows the same rule for that folder and for the names above: what you deleted there stays in the Trash, and its files are in `.local/share/Trash/files`.
- **When a restore fails and your files are as they were,** the backup stays ready in Settings. Free some space, type RESTORE again, and it is tried once more without another upload. It stays for half an hour, or until the system starts again. A backup that can't be restored at all isn't kept.
- **When the connection is cut while a restore runs,** for example by a proxy with a time limit, the restore goes on and Settings follows it to its end. If it fails, the next desktop that opens says "Restore failed" and why, also when Settings had said "Restore complete" because you were signed out by then. When the system doesn't answer for five minutes, Settings stops waiting and asks you to reload the page.
- **When a restore is cut short,** because the container stopped in the middle of it, the next start undoes it. The first desktop that opens after that says "A restore was interrupted. Your files are as they were before it.", also when the system started again in between, and so does the Logs app. Restore the backup again if you still want it. If something new lies in the place of an old folder by then, it goes into the `.imbatranim-rollback-…` folder under a name that begins with `newer-`, and the Logs app names the folder. So does a file or a folder from the backup in which something changed since, and the backup's database when you had worked on with it. When a version before 1.907 began that restore, everything it had moved in goes there, because that version noted too little to tell the backup's files from yours. A restore that was stopped after its last move is finished at the next start, not undone, and without a message.
- **When that can't be undone,** the desktop stays closed, deletes nothing, and the sign-in names the `.imbatranim-rollback-…` folder that has your files. Start the container once more. If the message comes back, put them back [from the host](#a-restore-that-could-not-be-undone).

A restore signs you out, because the backup brings its own password with it. Sign in with the password the backup was taken with.

## Back up from the host

If you have a shell on the Docker host, stop the container first: this copies `db.sqlite` as a file, and copying it while the server writes to it can give you a broken database.

```bash
docker run --rm -v infrastructure_imbatranim-home:/home/imbatranim -v "$(pwd)":/backup \
  alpine tar czf /backup/imbatranim-home-backup.tar.gz -C / home/imbatranim
```

Restore it into a fresh volume the same way in reverse: `tar xzf` instead of `czf`, extracting into the mounted volume.

## A restore that could not be undone

Do this only when the sign-in still says, after a second start, that a restore did not finish. The message also says what failed: a full or read-only disk stops these commands too, so solve that first.

Stop the container. Then move what the restore had put in the home out of the way, and your files back in its place. Take the folder's name from the message:

```bash
docker run --rm -v infrastructure_imbatranim-home:/home/imbatranim alpine sh -c '
  cd /home/imbatranim/.imbatranim-rollback-NAME && mkdir -p ../from-the-backup || exit 1
  for f in * .[!.]*; do
    case "$f" in .imbatranim-undo*) continue ;; esac
    [ -e "$f" ] || [ -L "$f" ] || continue
    [ ! -e "../$f" ] && [ ! -L "../$f" ] || mv "../$f" ../from-the-backup/ || exit 1
    mv "$f" .. || exit 1
  done
  rm -f .imbatranim-undo.json'
```

Start the container and sign in with your old password. A folder that only the backup had stays in your home. When everything is there, delete `from-the-backup` and the `.imbatranim-rollback-…` folder. If the folder has a file `.imbatranim-undo-database`, your `DB_PATH` lies outside what the backup holds: that file is your old database, so move it to that path before you start the container.

## A lost password

There is no "forgot password" flow. Setup runs once and refuses to run again while an owner exists, so nobody can reset the password silently. If you're locked out, back up the volume first, stop the container, and clear the owner from the database. Everything else stays:

```bash
docker run --rm -v infrastructure_imbatranim-home:/home/imbatranim alpine sh -c \
  "apk add -q sqlite && sqlite3 /home/imbatranim/.imbatranim/db.sqlite \
   'DELETE FROM local_owner; DELETE FROM local_session;'"
```

Start it again and **Set up this machine** runs once more.
