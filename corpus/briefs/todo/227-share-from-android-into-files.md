# Brief 227: Share from Android into Files

**Depends on:** nothing.

**Builder:** Sonnet: a few lines of the manifest, one route and an existing dialog.

**Before you start:** run `brief-board guide`.

Filed 2026-12-23 from [the weight and reach research](../../wiki/research-weight-and-reach.md). Calls marked (planner)
are Claude's.

## Context

To get a photo from the phone into the home folder you open the desktop, open Files, find the folder and upload. An
installed web app can be in Android's own Share list instead, with
[`share_target`](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target) in
its manifest. Chrome on Android has it since version 76. Firefox and Safari don't, and lose nothing.

The desktop is installable already (`apps/core/public/manifest.webmanifest`).

## Decisions

All settled. None is open.

- **Share files, and text or a link.** Text and links become a new `.txt` file named after the shared title or the
  date.
- **A route on the server takes it** (planner): a `POST` to `/share-in`, which puts the files in a waiting folder and
  answers 303 to the desktop with an id. No service worker: the desktop has none, and one only for this would bring
  its caching questions along.
- **Then the desktop asks where.** Its existing folder dialog opens, "Save 3 files to", starting in the folder used
  last for this. Cancel deletes them. A name that exists gets a number, as an upload does.
- **Only with a sign-in.** Without one the route takes nothing and shows the sign-in with "Sign in, then share again".
- **The route checks where the request comes from** like every other one. Find out first what Chrome sends as `Origin`
  for a share: if it is the word `null`, today's guard refuses it. Then the route accepts `null` only together with
  `Sec-Fetch-Site: none`, which a web page can't forge. If neither is so, stop and report. Find out in the same try
  whether the sign-in's cookie comes along (`SameSite=Lax` on a `POST`). Without it this way doesn't work: stop and
  report too.
- **Limits:** the upload's size limit, 50 files, and the waiting folder is emptied after an hour.
- **After a deploy** Android learns about it when Chrome next refreshes the installed app, within some days.
  Installing again is faster. The outcome note says so.

## Files you OWN

- The manifest, a new `apps/backend/src/modules/share-in/` with its specs
- `apps/core/src/shared/lib/shareIn.ts` (new) and one line where the desktop starts, with tests
- `docs/getting-started.md` (two sentences), `corpus/log.md`

## Files you must NOT touch

- `identity.guard.ts` for any other route, the files module beyond its public functions

## What to do

1. The `Origin` and cookie questions, on a real Android device over `adb reverse` or in the emulator.
2. The route with its specs: no sign-in, too large, a name with a slash, two shares at once.
3. The dialog.

## Acceptance

- From Android's gallery, two photos through Share, into a chosen folder. The same with a link from Chrome.
- A form on another site that posts to the route is refused.
- `npm run check` exits 0. Deploy step: `server`, the owner's.
