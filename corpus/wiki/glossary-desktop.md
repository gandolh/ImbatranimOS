---
summary: Vocabulary for the desktop's icons (2026-12-04) — Desktop folder and launcher, the phone's windows sheet (2026-12-11), the left desktop a new tab goes on with (2026-12-27), and the synonyms they displace (desktop directory, shortcut, desktop file). The rest of the vocabulary is in glossary.md.
updated: 2026-12-27
---

# Glossary: the desktop

Split from [glossary.md](glossary.md), same rules: definitions only, one name
per concept, the synonyms it displaces under _Avoid_. The calls behind these
terms are in [decisions-desktop.md](decisions-desktop.md).

**Desktop folder**:
`~/Desktop`, the home root's `Desktop` folder, whose folders, files and
launchers the desktop draws as icons.
_Avoid_: desktop directory, desktop files layer. Not the *desktop layer*,
which is an add-on painting on the desktop.

**Launcher**:
A freedesktop desktop entry in the Desktop folder that names an app in
`X-Imbatranim-App`, drawn on the desktop as that app's icon and label.
_Avoid_: shortcut, desktop shortcut, app icon (for the file). A Linux app's own
desktop entry, which Start reads, is not a launcher.

**Windows sheet**:
On a phone, the list of open windows that the taskbar's windows button (the
open-window count) opens, to switch to a window or close it; it takes the task
strip's place there.
_Avoid_: recents, app switcher, task switcher (those name Alt+Tab),
overview.

**Left desktop**:
A desktop that no tab shows and the server keeps, with its programs and its
windows. The next new tab goes on with the one that was left last.
_Avoid_: detached session, saved session, background desktop, old desktop.
