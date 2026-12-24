# Brief 238: The docs build takes `domutils` 4.1 through a small layer of our own

**Depends on:** none in this repo. The layer's source and its tests are in the skill library's `corpus-docs-site`
skill, under `references/domutils-compat/`.

**Builder:** Sonnet: a recipe that was run in copies of two docs builds, with a check after each step.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from a trial of that day, after the owner's answer: a troublesome package is replaced, or we write a
small one of our own, before it is accepted.

## Context

`package-lock.json` holds `domutils` at 2.8.0 and 3.2.2. `npm audit` names six advisories against every version up to
4.0.2, two of them high. All six are about deeply nested or wide documents: time that grows with the square of the
size, or a call stack that overflows. They are fixed in 4.1.0.

It comes in through Docusaurus 3.10.2: `html-webpack-plugin` over `renderkid`, the blog plugin and the local search
plugin over `cheerio`, and `svgo` over `css-select`. No release of those packages asks for 4.1. A plain override to
`^4.1.2` gives a clean audit and a docs build that fails with `adapter.isTag is not a function`: the 4 line no longer
exports seven names its older callers use.

The layer is a folder package of 29 lines, `domutils-compat`. It exports everything the fixed `domutils` exports and
adds the seven names back. It walks no tree itself. The real package is installed under the name `domutils-upstream`,
so `npm audit` still checks its true name and version.

The trial, in copies of two docs builds of this kind:

| | Before | With the layer |
|---|---|---|
| `npm audit`, with and without dev packages | 33 high | 0 |
| The docs build | exit 0 | exit 0 |
| Built files | 62 and 108 | the same count, every file byte for byte the same |
| `search-index.json` | the same size | byte for byte the same |
| A search in a browser | a hit opens | a hit opens |

## Decisions

All settled. None is open.

- **The folder is `vendor/domutils-compat/`,** beside the `package.json` that owns the lockfile: `package.json`,
  `index.js`, `index.d.ts` and `README.md`, byte for byte as the skill holds them, without its `test/`. The order
  names where they are and gives their checksums.
- **Two steps, in this order, and npm writes the lockfile:**
  1. `"domutils": "^4.1.2"` under `overrides`, then `npm install`, then `npm update domutils`. The lockfile now holds
     one `node_modules/domutils` at 4.1.2 and no nested copy.
  2. `"domutils": "file:./vendor/domutils-compat"` under `dependencies`, and the override becomes
     `"domutils": "$domutils"`. Then `npm install` twice.
- **Never one step, and never a lockfile edited by hand.** Both at once on a lockfile that still holds a nested copy
  writes links to folders that don't exist, and `npm audit` then shows a clean result over a broken lockfile. So the
  proof is `npm ls domutils`, not the audit alone.
- **Every chain is listed first.** `npm ls domutils` before the change says who asks for it. A chain outside the docs
  build (a site's or an app's own build) gets the same comparison of its built files as the docs build.
- **Where a checker of this repo complains about the new folder or the new dependency, it gets one entry:** the folder
  in the ignore list of Prettier or ESLint beside `vendor/house-style/`, `domutils` in knip's `ignoreDependencies`.
  The four files are not edited.
- **Where an image's `npm ci` reads this lockfile, its Dockerfile copies the folder in before that line.** Without the
  folder `npm ci` still exits 0 and leaves a link that leads nowhere.
- **An `audit-accepted` line, an override or a dependency named `domutils` that is there today goes first.**
- **Nothing deploys on its own.** The built files are the same. The next deploy carries the new lockfile.
- **The day it goes:** when `cheerio`, `cheerio-select`, `css-select`, `htmlparser2` and `renderkid` ask for
  `domutils` 4.1 or newer themselves, the dependency, the override and the folder are removed together.

## Files you OWN

- `package.json`, `package-lock.json`, `vendor/domutils-compat/` (new)
- One entry in an ignore list of Prettier, ESLint or knip, only where its check asks for it
- `COPY` lines in `infrastructure/Dockerfile`, only in the stages whose `npm ci` reads this lockfile
- `corpus/`: a decision with the reason and the day it goes, the log entry, the closeout

## Files you must NOT touch

- The four files' content, every other override, and the code of the apps

## What to do

1. Before any change, from a clean `node_modules`: `npm ci`, both audits with their counts, `npm ls domutils`, the
   docs build, and a list of its built files with their checksums. Keep them in the scratch folder.
2. Search `corpus/` and every `package.json` for `domutils`.
3. Copy the folder in and check the four checksums.
4. Step 1 of the recipe. Read the lockfile: one `node_modules/domutils` at 4.1.2, no nested copy.
5. Step 2. `npm ls domutils` exits 0 with every user on `./vendor/domutils-compat`. A third `npm install` changes
   nothing.
6. After, from a clean `node_modules` again: `npm ci`, both audits, the docs build, the file list against the one from
   step 1, and one search in a browser. Serve the built site with a plain static server: `docusaurus serve` answers
   the search index with a redirect and the box stays on "loading".
7. The repo's checks, and a Dockerfile if one reads this lockfile.

## Acceptance

- Neither audit names `domutils`, and no advisory appears that wasn't there before.
- `npm ls domutils` exits 0 and shows every user on `./vendor/domutils-compat`.
- The docs build exits 0. The list of built files is the same, and every file is the same byte for byte. A file that
  differs is named with its reason, and no page's text differs.
- A search in the built site opens a hit.
- `npm run check` exits 0. Nothing deploys on its own.

## Outcome (2026-12-24)

Built as written, in the commit whose subject ends in "(brief 238)", version 1.730.0. Two things came out other than
the brief expected: one more user of `domutils`, and so two `COPY` lines in the Dockerfile.

**The four files** in `vendor/domutils-compat/`, by `sha256sum`, the same as the source's list:

```
40c10b33d9ce19067952ff317d144edfe3bd478b0bb0f56ee168712267cceef6  package.json
24164150e0daff17ca6ec490109a67f24bb35d26cdec84d19fbd7713201c8897  index.js
7206c6177366dc827ff987285c3cac3888d2b8077dc0a881d58523317bf5fef8  index.d.ts
65b726b5e3055eee0f6ea457d530b60255d4d74d10565020ddd559036ee0326f  README.md
```

**Who asked for `domutils` before the change** (`npm ls domutils`, exit 0):

- compodoc's `cheerio` 1.2.0, with `cheerio-select` 2.1.0, `css-select` 5.2.2 and `htmlparser2` 10.1.0, on 3.2.2;
- Docusaurus's `renderkid` 3.0.0 under `html-webpack-plugin`, with `css-select` 4.3.0 and `htmlparser2` 6.1.0, on a
  nested 2.8.0;
- the blog plugin's `cheerio` 1.0.0-rc.12, with `htmlparser2` 8.0.2, on 3.2.2;
- `@mercuryworkshop/scramjet` 1.1.0 in the backend, with its `htmlparser2` 10.0.0, on 3.2.2.

The brief names the Docusaurus chains. compodoc's is part of the same docs build. Scramjet's is outside it, and the
tree shows no `svgo` chain.

**The two steps.** After step 1's `npm install` the lockfile still held 3.2.2 and the nested 2.8.0. `npm update domutils`
left one `node_modules/domutils` at 4.1.2 and no nested copy. After step 2 the lockfile holds `node_modules/domutils` as
a link to `vendor/domutils-compat`, `node_modules/domutils-upstream` at 4.1.2 and `vendor/domutils-compat`. The second
`npm install` dropped one `"name"` line the first had written, and a third changed nothing.

**What moved in the lockfile.** Added: `domutils-upstream` 4.1.2 with `dom-serializer` 3.2.0, `domelementtype` 3.0.0 and
`domhandler` 6.0.1 under it, and the folder's own entry. Removed: the nested `domutils` 2.8.0 and `dom-serializer` 1.4.1
under `renderkid`. `node_modules/domutils` changed from 3.2.2 to the link. `entities` 9.0.0 was shared already. No other
entry changed.

**Acceptance, line by line.**

| Line | Result |
|---|---|
| Neither audit names `domutils`, and no advisory is new | `npm audit` went from 38 findings to 3, `npm audit --omit=dev` from 37 to 3. The six `domutils` advisories are gone from both and none is new. `dompurify` (high) and `semver` (moderate) stay. |
| `npm ls domutils` exits 0, every user on the folder | Exit 0 after a clean `npm ci`. Every user above reads `domutils@npm:domutils-compat@1.0.0 -> ./vendor/domutils-compat`. |
| The docs build exits 0 and writes the same files | Exit 0 before and after, each from a clean `npm ci`, 680 files both times. The 209 files Docusaurus writes are the same byte for byte, `search-index.json` among them. 18 of compodoc's 471 reference files differ, see below. No page's text differs. |
| A search in the built site opens a hit | From a plain static server, in headless Chromium: the index answers 200, "Xwayland" shows 16 hits, and the first opens "Decisions: Linux apps, after the build" at its heading, with the word on the page. |
| `npm run check` exits 0 | Exit 0 in the dev container, in a folder with a fresh `npm ci` from the new lockfile (82 s with `npm ls`). |
| Nothing deploys on its own | Nothing was deployed and no image was built. |

**The 18 reference files that differ** are compodoc's own doing. Two more runs of the reference step on the new lockfile
differed from each other in 8 files of the same kinds, and from the build in 18 and 20.

- `llms.txt` carries the time it was written, and lists two same-named items in either order.
- `interfaces/Job.html` and `interfaces/Job-1.html` are two interfaces named `Job`. Which one gets which file name
  changes from run to run, and `js/search/search_index.js` follows with 129 links.
- `miscellaneous/functions.html` and `variables.html` hold the same pieces in another order.
- Six module pages and their `dependencies.svg` (Identity, LinuxApps, Logs, Marketplace, Pty, UpgradeRoutes) draw the
  same graph with its clusters in another order, two of them at other positions. The text between the tags is the same
  in all twelve.

**Scramjet.** The backend imports `@mercuryworkshop/scramjet/path` and serves the package's prebuilt files. All 47
files of its `dist` and `lib` are the same before and after. Those files have one file of `domutils` 3.2.2 built in,
which this change can't reach and the audit no longer speaks for
([decisions-house-style.md](../../wiki/decisions-house-style.md)).

**The Dockerfile, stage by stage.**

- `manifests` gets the `COPY` line. It runs no `npm ci`, but `deps` and `proddeps` both start from its files, and the
  image script's hash of this stage now covers the folder.
- `deps`: the link exists, since `domutils` is the root's own dependency. The folder comes from `manifests`.
- `builder` and `dev` are built on `deps` and have the folder.
- `proddeps`: the link exists, because Scramjet lists `domutils`. A trial of that stage's install from the new
  lockfile, without the folder, exits 0 and leaves `node_modules/domutils` leading nowhere. With the folder both
  `require("domutils")` and `import` load it. The folder comes from `manifests`.
- `prod` takes `node_modules` from `proddeps`, the link with it, and gets a `COPY` line of its own. Nothing the backend
  runs loads `domutils` today.
- `wayland-host`, `icon-themes`, `runtime-base` and the bench Dockerfile read no lockfile.

**The checkers.** Prettier passes on the folder as it is. ESLint doesn't lint it. knip named `domutils` as an unused
dependency, so the root has it in `ignoreDependencies`.

**Not run:** an image build, and the deploy. The first image build after this is the check of the two `COPY` lines.
