---
title: Notepad's Save button is cut off on a touch phone
created: 2026-12-27
status: promoted
tags: [notepad, ui, phone]
---

# Notepad's Save button is cut off on a touch phone

Promoted on 2026-12-27 to [brief 305](../briefs/todo/305-notepads-bar-grows-with-its-buttons-on-a-touch-screen.md).

Seen in the walk of [brief 218](../briefs/done/218-windows-come-back-with-what-was-open.md), and older than it.

- **What a person sees:** at 390x844 with touch, the Save button in Notepad's bar is taller than the bar, and its top
  edge is cut.
- **Where:** `apps/add-ons/notepad/src/components/NoteEditor.tsx:724`. A touch screen gives controls a larger smallest
  size, and the bar keeps its height.

Done when the button is whole at 390x844 with touch, in light and dark, and nothing else in the bar moved at desktop
size.
