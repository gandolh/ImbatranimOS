# Brief 303: The web build carries the licence texts of every package in it

**Depends on:** none.

**Builder:** Sonnet: a setting of the build tool, three texts and a check.

**Before you start:** run `brief-board guide`.

Filed 2026-12-27 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

The desktop's web files hold code from many open source packages. Most of their licences ask that the text goes along
with the code. The build drops those texts today, and only the two packages behind the Media Player's films have
theirs beside it.

`apps/core/vite.config.ts` has no setting for it. Vite 8 has one, `build.license`. It writes the name, version,
licence name and licence text of every package that a chunk of the build was made from. Read in the installed version
(`node_modules/vite/dist/node/index.d.ts:2862`), not run.

What it doesn't see, read in its code and in ours:

- **Code that is built apart from the chunks.** The five workers of Monaco
  (`apps/add-ons/code-editor/src/monacoSetup.ts:3`) are built on their own, but Monaco itself is in a chunk, so its
  licence is listed. The worker of `@mediabunny/ac3` (`apps/add-ons/media-player/src/film/dolby.ts:4`) is copied as a
  file, and `apps/core/public/licenses/NOTICE.txt` covers it.
- **Notices beside a licence.** It takes one file for each package, named licence, license or copying. Monaco has its
  own list of others' code in `node_modules/monaco-editor/ThirdPartyNotices.txt`.
- **What is no package.** The four fonts in `apps/core/src/assets/fonts/` are under the SIL Open Font License 1.1, and
  its text isn't in the build.

`NOTICE.txt` names mediabunny 1.66.8, @mediabunny/ac3 1.66.8 and a commit of FFmpeg by hand, so a newer version makes
it wrong without a sign.

## Decisions

All settled. None is open.

- **Vite's own setting, no new package.** The list goes into the folder that has the notices today, as a text file
  that a browser opens.
- **The fonts' licence and Monaco's notices go into the same folder.** The font licence is a file in the repo, with
  the four copyright lines out of the font files themselves. Monaco's notices are copied out of the installed package
  by the build, so they follow its version.
- **`NOTICE.txt` stays written by hand,** because it says things that no tool knows: where the decoder runs and how to
  swap it. A test in `scripts/` compares its two versions and the FFmpeg commit with the installed packages
  (`node_modules/@mediabunny/ac3/README.md` names the commit) and says what to edit. `scripts/icon-set-sizes.test.mjs`
  is the pattern, and `npm test` runs such files since brief 259.
- **A package without a licence text fails nothing by itself.** The builder looks through the list once and names each
  one in the outcome.
- **No link and no word on a screen.** The files are served and not shown, so a person sees no difference.
- **The docs site and the backend's own packages are left out.** The todo is about the desktop's web files. The
  server's packages come with their licence files in `node_modules`.
- **Stored data isn't touched.**

## Files you OWN

- `apps/core/vite.config.ts`, the folder `apps/core/public/licenses/`
- a new test in `scripts/` for the notice
- `apps/core/src/assets/fonts/README.md`: one line that says where the licence text is

## Files you must NOT touch

- `package.json`, `package-lock.json`, `apps/add-ons/`, `apps/core/public/licenses/LGPL-2.1.txt`,
  `apps/core/public/licenses/MPL-2.0.txt`

## What to do

1. Build once as it is and keep the list of files with their sizes.
2. Turn the setting on and add the two texts.
3. Compare the list with what is really in the build: make a throwaway build with source maps and collect every
   package named in them, the workers' maps included. Each one is in the new file, in `NOTICE.txt` or in the outcome
   with a reason.
4. Write the test for the notice. Change a version in a scratch copy of the notice and see it fail with a sentence
   that says what to do.

## Acceptance

- The comparison of step 3 leaves no package without a line. The outcome says how many there are.
- The files under `assets/` have the same names and sizes before and after.
- In a production image run on the builder's machine, each file of the licences folder answers 200 as text to a
  signed-in person, as `NOTICE.txt` does today.
- The first load of the desktop asks for none of them.
- `npm run check` exits 0.

Deploy step: `server`, the owner's.

## Outcome (2026-12-27)

Built as decided. Ready for deploy (`server`).

- **`licenses/PACKAGES.txt`** is Vite's own list (`build.license`), 161 kB. It has 112 packages: 107 under MIT, 2 ISC, 2 MPL-2.0 and 1 BSD-3-Clause.
  **Each has its licence name and its text,** so there is none to name here.
- **`licenses/MONACO-NOTICES.txt`** is copied by the build out of the Monaco that the Code Editor resolves. The build fails when the file isn't there.
- **`licenses/OFL-1.1.txt`** is in the repo, with the four copyright lines as they stand in the font files.
- **`scripts/media-player-notice.test.mjs`** compares `NOTICE.txt` with both installed packages and with the FFmpeg commit in the decoder's README. In a
  scratch copy a wrong version of either, a wrong commit and a missing line each failed, with a sentence that says what to write where.

**What is in the build and not in the list,** each with its reason:

- **Monaco's five workers** are built apart. Their maps name Monaco alone, which is listed.
- **`assets/mediabunny-ac3.worker-*.js`** is copied as a file. `@mediabunny/ac3` is listed, and `NOTICE.txt` covers it.
- **Three small scripts of Vite and Rolldown** (`preload-helper`, `rolldown-runtime`, `__vite-browser-external`, 3 kB together): the build tool writes
  them, and no package is behind them.
- **Tailwind CSS** writes the stylesheet, and Vite's list looks at scripts alone. The stylesheet begins with its name, version, licence and address.
- **Inside Monaco:** DOMPurify, which Monaco's notices don't name, and nine parts of Microsoft's own (`esm/external/`), under the licence of Monaco.
  Tailwind's and DOMPurify's texts are [a todo](../../todos/two-licence-texts-the-web-build-cant-see.md).

| Acceptance | Evidence |
|---|---|
| Every package in the source maps has a line | 252 maps, the five workers' among them, name 112 packages. The list has the same 112 |
| The files under `assets/` have the same names and sizes | 648 before and after, and the same bytes |
| Each file of the folder answers 200 as text to a signed-in person | On the built server with the built web files, not in the image: all six answer 200, `text/plain; charset=utf-8`, and open in a tab. As `NOTICE.txt` does today, they also answer without a sign-in |
| The first load asks for none of them | 127 requests in Chromium, none for a licence file |
| `npm run check` exits 0 | Not run here: once for the whole batch, on the merged main. Typecheck, ESLint, Prettier and the new test pass |

**Found on the way, and older:** a new version of a package that only an add-on uses doesn't make turbo build the desktop again, so a kept build could
be sent with the old package and the old list. It is [a todo](../../todos/a-new-version-in-an-add-on-doesnt-rebuild-the-desktop.md).
