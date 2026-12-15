---
title: Small-screen leftovers the builder of briefs 143 to 153 saw and left alone
created: 2026-12-10
status: promoted
tags: [phone, touch, ui]
---

# Small-screen leftovers the builder of briefs 143 to 153 saw and left alone

**Promoted.** The last open item, the task strip, is [brief 168](../briefs/done/168-the-windows-sheet-on-a-phone.md), filed 2026-12-12; a touch tablet got its room back in brief 166.

Each was outside its brief's scope, or needs a call the brief did not give, so each was noted and left alone. Sort them
into briefs, or fold them into a later brief that already touches the same file.

- **Promoted to [brief 168](../briefs/done/168-the-windows-sheet-on-a-phone.md).** **The task strip is narrower than one task at 360 and 768** (brief 145). With four windows the strip is 35 px at
  360x640 (a phone task is 48 px) and 36 to 43 px at 768x1024 (a tablet task is 81 to 110 px, its title shown), so the
  focused task is centred but never whole. On the touch tablet the four 44 px workspace pips (brief 141) and the tray's
  CPU and memory figures take the room. The owner's call 1 in
  [research-phone-and-small-screens.md](../wiki/research-phone-and-small-screens.md) (a windows button with a sheet)
  would answer both widths; hiding the pips or the figures on a touch tablet would answer 768 alone. The owner chose the windows button and sheet on 2026-12-11, but no brief was written: since brief 155 the strip at 360 is 56 to 58 px against a 44 px task, and brief 166 (one workspace button on a touch tablet) will widen the 768 strip, so no touch screen will have a strip that cannot hold one task. The item stays open for a new trigger.
- **Promoted to [brief 155](../briefs/done/155-the-taskbar-is-44-px-wide-under-380-px.md).** **`max-[380px]:w-[44px]` never applies** in `Taskbar.tsx`: the `phone:` variant is `:root &`, so `phone:w-[48px]`
  wins and Start, Search and the tasks are 48 px wide at 360, where 44 was meant. The 8 px it would give back still
  leave the strip short of one task.
