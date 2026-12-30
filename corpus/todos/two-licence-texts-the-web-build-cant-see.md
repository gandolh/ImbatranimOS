---
title: Two licence texts that the web build can't see
created: 2026-12-27
status: promoted
tags: [build, licences]
---

# Two licence texts that the web build can't see

Promoted to [brief 358](../briefs/done/358-the-licences-folder-has-every-text.md) on 2026-12-29.

Left by [brief 303](../briefs/done/303-the-web-build-lists-the-licences-of-its-packages.md). `licenses/PACKAGES.txt` has every package that a
script of the desktop was made from. The code of two others is in the build without their licence text:

- **Tailwind CSS** (MIT) writes the desktop's stylesheet. Vite's list looks at scripts alone. The stylesheet begins with Tailwind's own line: name,
  version, licence and address.
- **DOMPurify** (Apache-2.0 or MPL-2.0) is copied into Monaco's own code. Monaco's `ThirdPartyNotices.txt` doesn't name it, though its copy begins
  with a licence line. The build drops that line. Monaco's package has DOMPurify as a dependency too, with its `LICENSE` file, in
  `node_modules/monaco-editor/node_modules/dompurify/`.

Done when both texts are in the licences folder, written by the build so that they follow the installed version.
