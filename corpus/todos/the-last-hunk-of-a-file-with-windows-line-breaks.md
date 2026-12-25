---
title: The last hunk of a file with Windows line breaks isn't staged right
created: 2026-12-25
status: promoted
tags: [git, files]
---

# The last hunk of a file with Windows line breaks isn't staged right

Promoted on 2026-12-25 to [brief 244](../briefs/done/244-one-hunk-of-an-old-text-file-is-staged-as-it-is.md), which repaired
it on the same day: `diff` takes only git's `\n` off, for every file.

Found while building [brief 244](../briefs/done/244-one-hunk-of-an-old-text-file-is-staged-as-it-is.md), and shown with real
git on an invented repository. It has nothing to do with letters: plain ASCII is enough.

`diff` in `apps/backend/src/modules/git/git.service.ts` takes `\r\n` off the end of its answer. The `\n` is git's, but the
`\r` belongs to the file's last line there. Git GUI puts a `\n` back, so its patch for the last hunk of the file lacks that
`\r`:

- When the file goes on after the change, git refuses: "patch does not apply".
- When the changed line is the file's last one, git takes the patch, and the index has `\n` where the file has `\r\n`.

Brief 244 keeps the `\r` where the diff has windows-1250 letters. It left every other file as it was, because its order was
that nothing changes for a UTF-8 file.

**The repair** is to take only the `\n` off, for every file: one regular expression in `diff`, and the test "reaches git
byte for byte, with the line breaks of Windows" in `git.old-text.real.spec.ts` then expects the `\r`. Compare the index with
what `git add -p` gives.
