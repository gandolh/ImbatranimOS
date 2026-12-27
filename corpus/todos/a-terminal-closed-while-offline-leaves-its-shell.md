---
title: A Terminal closed while offline leaves its shell
created: 2026-12-27
status: promoted
tags: [terminal, sessions]
---

# A Terminal closed while offline leaves its shell

Promoted on 2026-12-27 to [brief 328](../briefs/done/328-a-terminal-closed-while-offline-ends-its-shell.md).

Noticed by the builder of [brief 216](../briefs/done/216-a-desktop-keeps-running-when-its-tab-goes.md).

- **What happens:** a Terminal window that is closed while its connection is down can't tell the server. Its shell
  stays, and holds one of the 12 places for shells, until log off or until the desktop's 24 hours are over.
- **Who notices:** somebody on a poor link who opens and closes many Terminals, when the thirteenth is refused.

Done when a window that closes without a connection ends its shell at the next one (the desktop knows which windows it
still has), with a test.
