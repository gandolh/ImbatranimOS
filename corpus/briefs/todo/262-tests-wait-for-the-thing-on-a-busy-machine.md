# Brief 262: The tests that measured the machine wait for the thing itself

**Depends on:** 261 first: one of the tests hangs on that clock too.

**Builder:** Sonnet: limits and waits in eight test files, no code of the app.

**Before you start:** run `brief-board guide`.

Filed 2026-12-24 from this repo's open todos, which the owner had read and asked to be built: stored data stays as it
is, and nothing a person sees changes without an approved drawing. The code was read again before filing. Line numbers
are from that day.

## Context

Seven tests failed once each on a loaded machine and passed right after. Nothing was wrong with the code. They lean on
a fixed wait or on a default limit that is too short for their work. After this they wait for the thing, or have a
limit that fits.

All were seen by builders between 2026-12-22 and 2026-12-24, at a load of 13 to 35 on 16 processors. Where they stand
today:

- `apps/backend/test/local-identity.e2e-spec.ts:143` makes nine real password checks inside Jest's 5 s, and `:124`
  beside it makes six. Their neighbours have `WITH_REAL_HASHING_MS` (`:36`).
- `apps/backend/src/modules/backup/backup.links.spec.ts:411`, "can't bring anything at a database's", and the five
  tests of `apps/backend/src/modules/backup/backup.data-moves.spec.ts` at `:114`, `:129`, `:144`, `:166` and `:184`
  each run a whole restore inside 5 s. The first test of that second file has 20 s (`:112`).
- `apps/core/src/modules/marketplace/KitAppHost.test.tsx:184`: `settle()` waits 20 times 10 ms, then the test expects
  the app's element.
- `apps/add-ons/file-manager/src/components/EntryIcon.test.tsx:90` draws 2,000 rows inside the default limit.
- `apps/core/src/modules/linux-windows/connection.test.ts:162` gives the tab one second, the default of `vi.waitFor`,
  to give VP8 up. Four more waits in the file have the same default.
- `apps/backend/test/marketplace.e2e-spec.ts:384` got a 503 where a server starts, once. The test shows the number and
  not the sentence, so nobody knows why.
- `apps/core/src/shared/components/taskbar/WindowsButton.test.tsx:71`: brief 187 repaired what made it slow. When it
  fails, the next test in the file fails with it.

## Decisions

All settled. None is open.

- **No assertion gets weaker,** no test is skipped, and no retry is added.
- **A limit only where the work is real:** the password checks take `WITH_REAL_HASHING_MS`, the restores and the 2,000
  rows take 20 s. The 2,000 stay, because a list that long is what the test is about.
- **The Marketplace host's tests wait for what comes and keep `settle()` for what must not come.** A new helper goes
  on firing the stylesheets' load events until the thing is there, for 10 s at most. A test that expects nothing to
  appear still waits the fixed time.
- **The 503 says its reason.** When the lease is refused, the test's message carries the answer's sentence and the
  output the server wrote. Its cause isn't guessed at: the next failure will name it.
- **The windows button: find why one failure takes the next test with it,** by making the first one fail on purpose.
  Repair the file's setup or clean-up so that each test stands alone.

## Files you OWN

- The eight test files above.

## Files you must NOT touch

- Any file that isn't a test, and the shared settings of Jest and Vitest: a higher limit for all would hide the next
  slow test.

## What to do

1. Go file by file, and run each file alone after its change.
2. For the last one, make "shows 0 with no windows" fail with a wrong sentence and watch the test after it.
3. Run the whole of `test` and `test:e2e` three times with every processor kept busy by another job.

## Acceptance

- Step 3 passes three times in a row, with the load average written in the report.
- With "shows 0 with no windows" made to fail, the test after it passes.
- `git diff` shows no `expect` removed and none made looser.
- `npm run check` exits 0.
