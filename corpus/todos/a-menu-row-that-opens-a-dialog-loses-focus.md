---
title: A context-menu row that opens a dialog loses focus to the closing menu
created: 2026-12-04
status: promoted
tags: [kit, a11y]
---

# A context-menu row that opens a dialog loses focus to the closing menu

When a context-menu row opens a kit dialog in the same click, the menu hands focus back to its trigger after the
dialog has taken it, and the dialog's field is left unfocused. Brief 127's New and Rename rows avoid it by waiting one
task before they open the prompt (`c671ba07`). Other rows that open a dialog straight from the menu likely have the same
fault.

Find every such row, and fix it once in the kit (the menu's `onSelect` path, or the dialog opening after the menu's
close) rather than with a wait in each row.

Promoted 2026-12-05 to [brief 151](../briefs/done/151-a-menu-row-that-opens-a-dialog-keeps-focus.md), done the same day.
