# Brief 358: The licences folder has every text, and says when a file isn't there

**Depends on:** brief 357. Without it a kept build could hold an old text.

**Builder:** Sonnet: two files that the build copies, and two paths in one list.

**Before you start:** run `brief-board guide`.

Filed 2026-12-29 from the open todos of this project, after each was read again in the code. Line numbers are from
that day.

## Context

The desktop's web files come with a folder of licence texts. Two packages are in the build without theirs: Tailwind
CSS and DOMPurify. And when somebody asks that folder for a file it doesn't have, the server answers 200 with the
desktop's page instead of saying that there is none.

From the todos `two-licence-texts-the-web-build-cant-see` and `files-can-keep-an-error-after-an-ended-sign-in` (its
line about `/licenses/`).

- **Tailwind CSS** writes the desktop's stylesheet, and Vite's list of licences looks at scripts alone.
- **DOMPurify** is copied into Monaco's own code. Monaco's `ThirdPartyNotices.txt` doesn't name it, and the build
  drops the licence line that the copy begins with. Monaco has the package as a dependency too, with the same version,
  3.4.15.
- The plugin `monacoNotices` (`apps/core/vite.config.ts:87-99`) already copies one text out of an installed package at
  the build.
- **The 200:** the static server sends the desktop's page for every path it doesn't know
  (`apps/backend/src/app.module.ts:33-37`). So a check of the licence texts has to look at the content type as well,
  as the walk of 2026-12-27 found. A script under `/assets/` that is gone gets the page too.

## Decisions

All settled. None is open.

- **The build copies both texts out of the installed packages,** so they follow the version:
  `node_modules/tailwindcss/LICENSE`, and the `LICENSE` of the DOMPurify that Monaco resolves, today
  `node_modules/monaco-editor/node_modules/dompurify/LICENSE`. The files are named `TAILWIND.txt` and `DOMPURIFY.txt`,
  in capitals like the others there, and each is the package's text byte for byte.
- **One plugin for all three texts.** `monacoNotices` becomes `licenceTexts`, with the three as a list.
- **A missing file fails the build,** as Monaco's does today. If Monaco drops DOMPurify one day, the build says so and
  somebody looks.
- **`/licenses/` and `/assets/` join the paths for which the desktop's page isn't sent** (`exclude`, in the form of
  `/api/{*path}` that is there). Nest's `serve-static` 5.0.5 serves the files that exist before it looks at that list,
  so they are served as before, and a missing one goes on to the ordinary 404.
- **A known side effect:** the package reads the same list when the static server fails. A range past the end of an
  asset is then a 404 and not a 416. Nothing in the desktop asks for such a range.
- **No link and no word on a screen,** as brief 303 decided: the texts are served and not shown.
- **Every other unknown path still gets the desktop's page.**

## Files you OWN

- `apps/core/vite.config.ts`
- `apps/backend/src/app.module.ts`
- `apps/backend/test/static-site.e2e-spec.ts` (new), `scripts/licence-texts.test.mjs` (new)

## Files you must NOT touch

- `apps/core/public/licenses/`, `apps/core/turbo.json`, `apps/backend/src/static-assets.ts`,
  `apps/backend/src/main.ts`, `package.json`, `package-lock.json` (but for the version of the commit)

## What to do

1. The server's test first. It sets `STATIC_ROOT` to a scratch folder before it loads `AppModule`, because the module
   reads it as it loads. The folder has an `index.html`, one file in `licenses/` and one in `assets/`. See the missing
   files answer 200.
2. The two paths in `exclude`.
3. The script test: from where the plugin looks, both `LICENSE` files are there, and the DOMPurify in Monaco's own
   code names the same version in its first line as the package whose text is copied.
   `scripts/media-player-notice.test.mjs` is the pattern.
4. The plugin, then one build. Compare the two texts in the output with the packages' files.

## Acceptance

- The new e2e test passes: in both folders a file that exists answers 200 with its own content type, and one that
  doesn't answers 404 without the desktop's page. `/` and an unknown path such as `/nowhere` still get the page.
- After a build the licences folder has `TAILWIND.txt` and `DOMPURIFY.txt`, the same bytes as in the packages, beside
  the texts it had. The names and sizes of the files under `assets/` are as before.
- With one of the two `LICENSE` files moved away in a scratch copy, the build fails and names it.
- `npm run check` exits 0. Deploy step: `server`, the owner's.

## Outcome (2026-12-30)

Built as decided. `licenceTexts` in `apps/core/vite.config.ts` copies the three texts, `exclude` in
`apps/backend/src/app.module.ts` has `/licenses/{*path}` and `/assets/{*path}`, and two tests hold both. Deploy step:
`server`, the owner's.

- **The server's test** failed before the change in its four cases of a missing file (200 for 404) and passes now. It
  starts the app with `NestFactory.create`: under `Test.createTestingModule` the static server registers nothing, and
  every file is a 404.
- **The build,** made natively and not in the dev container, which can't be built here (Docker Hub is refused):
  `TAILWIND.txt` (1,071 bytes) and `DOMPURIFY.txt` (11,358 bytes) are the packages' bytes. The 652 files
  under `assets/` have the names and sizes of a build of the commit before. With each `LICENSE` file moved away in a
  scratch copy, the build failed and named it.
- **The built server** on those files: the texts and a script are 200 with their own types, a missing file in either
  folder is 404, `/` and `/nowhere` are the desktop's page, and a range past the end of a script is 404, as the brief
  expected. The first page loaded in Chrome at 1280x800, with no answer of 400 or more but the 401 of `/api/me` before
  a sign-in. No signed-in walk was made.
- DOMPurify's package has two texts: `LICENSE` is Apache-2.0, the one copied, and `LICENSE-MPL` is the other choice.

Checks: `check:fast`, `check:conventions`, Prettier on the four files, `bash corpus/lint.sh`, the new e2e test with
`app.e2e-spec.ts` and `security.e2e-spec.ts`, `static-assets.spec.ts` and `scripts/licence-texts.test.mjs`. The full gate
was the controller's.

Not checked here: the image's build and the server in the image. Owner step: `npm run image`, start it, and ask it for
`/licenses/TAILWIND.txt`, `/licenses/DOMPURIFY.txt` and `/licenses/GONE.txt` (200, 200, 404).
