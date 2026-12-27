# Brief 298: extract says in plain words that a folder is read-only

The drawing for brief 298, approved by the owner on 2026-12-27 as drawn. This folder is the record of what was
approved. Nobody edits it later.

The pictures are of the real desktop with invented names, on a copy with the sketch in it. In the pictures of today
the scratch path was replaced by the path a real desktop shows.

| File | What it shows |
| --- | --- |
| `today-1280.webp` | Extract over a read-only folder as it was: the raw error with two long paths |
| `proposed-1280.webp` | The same as approved: the sentence names the folder |
| `today-390.webp` | A phone as it was: five lines |
| `proposed-390.webp` | A phone as approved: two lines |
| `proposed-390-dark.webp` | The approved line in the dark theme |
| `today-home-1280.webp` | The home folder read-only, as it was |
| `proposed-home-1280.webp` | The same as approved: "Your home folder is read-only" |
| `sketch.patch` | The sketch the proposed pictures were taken from |

## What is new

Extracting over a read-only folder says which folder it is. Before, the person read "EACCES: permission denied,
rename" and two long paths. On a phone the line shrinks from five lines to two.

## What stays as it is

Nothing is made writable, and what was unpacked before the clash stays. The sentence names the folder that refused:
with a read-only home and Documents chosen, it says that the home folder is read-only.
