---
summary: Vocabulary for the desktop's icons (2026-12-04) — Desktop folder and launcher, and the synonyms they displace (desktop directory, shortcut, desktop file). The rest of the vocabulary is in glossary.md.
updated: 2026-12-04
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
