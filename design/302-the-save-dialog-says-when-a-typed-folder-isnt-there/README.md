# Brief 302: the save dialog says when a typed folder isn't there

The drawing for brief 302, approved by the owner on 2026-12-27 with one choice, below. This folder is the record of
what was approved. Nobody edits it later.

The owner chose B: the list stays, and a red line above the name field says: There is no folder "New folder" here.

The pictures are of the real desktop with invented names, on a copy with the sketch in it. Two ways were drawn;
`sketch.patch` is the approved one, B.

| File | What it shows |
| --- | --- |
| `today-1280.webp` | "New folder/" typed and Save pressed, as it was: a file with that name is saved |
| `proposed-1280.webp` | The same as approved: the list stays, and a line names the folder |
| `today-390.webp` | A phone as it was |
| `proposed-390.webp` | A phone as approved |
| `proposed-390-dark.webp` | The approved line in the dark theme |
| `today-a-file-1280.webp` | "readme.txt/" typed beside a file readme.txt, as it was: it asks "Replace file?" |
| `proposed-a-file-1280.webp` | The same as approved: the line says that there is no such folder, and nothing is asked |
| `rejected-a-1280.webp` | Way A, which was not picked: the sentence "That folder isn't there." takes the list's place |
| `sketch.patch` | The sketch the proposed pictures were taken from |

## What is new

A name typed with a slash at its end, for a folder that isn't there, gets a red line above the name field: There is no
folder "New folder" here. Before, Save wrote a file with that name. "readme.txt/" typed beside a file readme.txt gets
the same line; before, it offered to overwrite that file.

## What stays as it is

The dialog's size, the list (it loses one line of height) and the typed name, which stays in the field so that it can
be mended. "Nowhere/new.txt" goes on saving as before.
