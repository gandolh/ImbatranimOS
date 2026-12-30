---
summary: Terminal calls of 2026-11-20, from the Ghostty research. A Terminal's shell outlives a close it didn't mean (30 s then, 24 hours since 2026-12-27) and comes back with its screen (revisits the 2026-08-06 deferral of reattach), and bash replaces BusyBox sh as the Terminal's shell, so background jobs follow the usual Unix hang-up (revisits 2026-11-03). Also the switch for screen readers (2026-12-24), letters that show before the shell answers on a slow link (2026-12-27), and the run order of briefs 98-116 and what each waits on.
updated: 2026-12-30
---

# Decisions: the Terminal (2026-11-20)

Made after [research-ghostty.md](research-ghostty.md) on the owner's word
("pick the best way, you can revert old decisions"). Each revisit is noted
where the old call lives.

## A Terminal's shell outlives a close it didn't mean

_2026-11-20._ Revisits "tmux reattach = future" (2026-08-06,
[decisions.md](decisions.md)) and the reattach line in
[real-os-gaps.md](real-os-gaps.md). When a Terminal's socket closes without
the tab saying it meant to (a reload, a dropped connection, a phone tab put
in the background), the backend keeps the pty for 30 s. A reconnect from the
same window within that time takes it back and gets its screen. Closing the
window still ends the shell at once.

- The window keys its pty by the desktop session id the PTY URL already
  carries plus a token the window keeps across a reload. A duplicated tab
  that brings a key already attached is refused and starts a fresh shell, as
  the Wayland session does with a reused id.
- A detached pty counts toward `MAX_SESSIONS`, and sign-out and the
  revocation sweep end it like an attached one. The idle cover screen
  doesn't freeze a Terminal: a build keeps running under it.
- It lives in the backend that already owns the ptys. No new process.
- *A window closed without a connection* (2026-12-27,
  [brief 328](../briefs/done/328-a-terminal-closed-while-offline-ends-its-shell.md)): the tab writes the shell down before
  it says `close`, and asks for its end over a route until the server has answered. Only a window that the person closed
  does this. The server never guesses it from the windows a desktop has, because a list that is late would end a job that
  runs. A shell that a tab shows is pinged first, and a tab that answers keeps it.
- *Revised 2026-12-27*: a shell waits 24 hours for its window, with its jobs, and a sign-in that ends closes its
  socket and leaves it running. A log off ends it ([how a left desktop is kept](decisions-sessions-and-weight.md#how-a-left-desktop-is-kept)).
- *After an ended sign-in the Terminal has Reconnect* (2026-12-28,
  [brief 329](../briefs/done/329-a-terminal-reconnects-after-an-ended-sign-in.md)), as after every other close, and the
  button brings the same shell back. Before, only a reload did. The page still doesn't try by itself, because each try is
  refused until somebody signs in.
- *A Terminal that lost its connection keeps trying* (2026-12-30,
  [brief 360](../briefs/done/360-a-terminal-comes-back-when-the-network-does.md)). After the first five tries it goes on
  every 30 seconds, the longest wait of the Linux windows, because a server that was away doesn't make the browser
  "online" again. It tries at once when the browser says `online` or the tab is shown again. The bar and the lines stay
  as the first five tries left them until a try has a connection. Nothing tries by itself after an ended sign-in, a
  shell that exited or couldn't start, or an ordinary close, and a 401 or 403 from `/me` ends the tries.
- *Added 2026-12-27*: a tab that asks for a shell another socket holds waits up to 2 seconds for that socket to answer.
  Everybody who asks meanwhile waits for the same answer, what a page sends in the wait counts once the shell is its
  own, and its sign-in is looked at again after the wait. A checked model holds these rules
  ([verify-terminal-sessions](../../.claude/skills/verify-terminal-sessions/SKILL.md)).

Rejected: tmux or dtach in the image as the session holder (a second
terminal emulator between the pty and xterm, its own key bindings and
scrollback, and a dependency); libghostty-vt snapshots (its C API broke
compatibility several times in 2026 and has no 1.0); no grace, as today.
**Why**: a reload or a dropped phone connection kills the running command
with no warning, while Linux apps already survive the same thing for 30 s.
VS Code's persistent terminal sessions also survive a window reload, so the
behaviour is what people already expect from a terminal in a browser-shaped
app.

## Bash is the Terminal's shell

_2026-11-20._ Revisits "A Terminal's background jobs live with the session"
(2026-11-03, [decisions-linux-apps-built.md](decisions-linux-apps-built.md)),
which rejected bash. The Terminal's shell becomes bash from Alpine, as the
`imbatranim` user's login shell.

- Background jobs follow the usual Unix rule. Closing a Terminal window hangs
  up its bash, which passes SIGHUP to its jobs. A job started with `nohup`,
  `disown` or `setsid` survives and lives as long as the desktop session, as
  before. A reload or a dropped socket no longer hangs anything up (the call
  above), which was the 2026-11-03 decision's reason.
- *Consequence*: an app started with a bare `&` now ends when its Terminal
  window is closed. That is a change the owner sees, so brief 104's hand-back
  leads with it.

Rejected: keeping BusyBox sh (it doesn't ask for bracketed paste and has no
hook that runs before a command, so every multi-line paste would need a
prompt and command marks couldn't tell when a command starts); zsh or fish
(larger, and not the Linux default); hanging up every process group when a
pty ends (the 2026-11-03 rejected option). **Why**: bash is the default
interactive shell on mainstream Linux; readline turns bracketed paste on by
default since bash 5.1; `PS0` marks a command's start, which OSC 133 needs;
Ghostty and VS Code ship shell integration for it. Its cost is a few MB on a
488 MB image; brief 104 measures it.

## A switch for screen readers, off at first

_2026-12-24._ xterm hides the lines it draws from screen readers. Its
`screenReaderMode` keeps the visible lines a second time as text and reads new
output aloud. A switch in Start's search turns it on, "Screen reader support in
the Terminal", kept in this browser under `imbatranim:terminal:screen-reader`.
It reaches every open Terminal at once, in other tabs too.

- The desktop takes one command source for each group, so the Terminal's two
  switches share one source (`index.ts` in `repl-interpreter`).

Rejected: on for everyone, since xterm then writes every visible line twice; a
setting of the home, since the need goes with the computer you sit at.

## Letters typed at the prompt show before the shell answers

_2026-12-23, built 2026-12-27 ([brief 222](../briefs/done/222-typed-letters-show-at-once-on-a-slow-link.md))._ Above 30 ms
from key to answer (the median of the last ten) a letter typed at the prompt shows at once, faint, and stops doing so
under 20 ms. There is no setting. It is drawn over xterm and never into it, so a wrong guess is removed by removing an
element.
Rejected: VS Code's version, 2,136 lines that lean on xterm's private parts for cases left out here.
**Why at the prompt only**: the shell marks where a command is typed, so nothing has to be guessed about vim, `less` or
a password question.
- *Consequence*: a prompt that comes while later keys are on their way isn't guessed at, because those keys may have
  started a command that asks for a password. A line typed ahead shows as it did before. The old prompts in a replayed
  screen count as no answer, for the same reason.
- *Consequence*: the guess depends on what bash sends back for a key. After a move to another bash or readline, type at
  the prompt on a slow link: if the answers changed, letters stop being guessed, and none is left behind.

## Run order of briefs 98-116

| Brief | What | Waits on |
|---|---|---|
| 98 | Pastes are made safe | nothing |
| 99 | Terminal links open http and https only | nothing |
| 100 | Hidden windows stop polling | nothing |
| 101 | Benchmark workloads and the measuring recipe | nothing |
| 102 | A Terminal's shell outlives a close it didn't mean | nothing |
| 103 | A reattached Terminal gets its screen back | 101, 102 |
| 104 | Bash is the Terminal's shell | 102 |
| 105 | The shell marks its prompts and the window takes titles | 104 |
| 106 | A long command's end is a toast; closing asks only while one runs | 105 |
| 107 | Jump between prompts; a click moves the cursor in the prompt | 105 |
| 108 | A Terminal opens in a folder | 105 |
| 109 | Taskbar buttons show progress and ask for attention | nothing (98-108 not needed) |
| 110 | A Linux app asks for attention | 109 |
| 111 | Terminal programs learn the light or dark mode | nothing |
| 112 | The Wayland host gets its own agent rules | 101 |
| 113 | xterm's WebGL renderer, measured | 101 |
| 114 | PTY output batched only when it floods, measured | 101 |
| 115 | The Wayland host encodes off its event loop, measured | 101, 112 |
| 116 | A debug overlay for Linux windows | nothing |
