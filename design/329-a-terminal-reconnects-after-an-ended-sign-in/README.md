# Brief 329: a Terminal has a Reconnect button after an ended sign-in

The drawing for brief 329, approved by the owner on 2026-12-27 with one choice, below. This folder is the record of
what was approved. Nobody edits it later.

The owner chose the shorter sentence, B: "Session ended. Press Reconnect to come back to this shell."

The pictures are of the real desktop with an invented account, on a copy with the sketch in it. In every run the
sign-in screen already covered the Terminal when the sentence appeared, so a person reads it after signing in again.
`sketch.patch` carries the approved sentence.

| File | What it shows |
| --- | --- |
| `today-1280.webp` | A Terminal after its sign-in ended, as it was: only a reload of the page brings the shell back |
| `proposed-1280.webp` | The same as approved: Reconnect, with the shorter sentence |
| `today-390.webp` | A phone as it was: the sentence is cut |
| `proposed-390.webp` | A phone as approved |
| `proposed-after-a-press-1280.webp` | After a press: the old output and the running program are back |
| `rejected-a-1280.webp` | Sentence A, which was not picked: it says "Sign in again", which is done by the time a person reads it |
| `sketch.patch` | The sketch the proposed pictures were taken from |

## What is new

A Terminal whose sign-in ended gets a Reconnect button that brings the same shell back, with its output and its
running programs. Before, the only way back was a reload of the page.

## What stays as it is

The shell and everything in it. Nothing connects by itself.
