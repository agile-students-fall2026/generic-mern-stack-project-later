# CI with GitHub Actions spike (#302)

Owner: Aashma. Checked: 2026-12-13.

**Question:** How do the back-end Mocha tests reach a database from GitHub Actions, which secrets does CI need, and does a new workflow clash with the instructor's `event-logger.yml`?

**Short answer:** CI should start its own throwaway MongoDB, as a single-node replica set, instead of using Atlas. With that, CI needs no repository secrets. Every back-end and front-end test runs without Google keys. A new workflow file runs alongside `event-logger.yml` without conflict.

## Method

1. Read `back-end/test/support/databaseHooks.js`, the test helpers, and every `process.env` read in `back-end/`.
2. Ran `npm test` in `back-end/` with `MONGODB_URI_TEST` removed from `.env` to see what happens without a database.
3. Searched `back-end/` for MongoDB features that a default container does not support.
4. Read `.github/workflows/event-logger.yml`.

## Findings

### The test run requires a database

`npm test` loads `test/support/databaseHooks.js` as a root hook. Its `beforeAll` throws if `MONGODB_URI_TEST` is missing or does not select a database named `later-test`. Running `npm test` without the value fails in that hook with **0 passing, 1 failing**: no test runs, including pure unit tests such as `googlePlaces.test.js`. The `describe.skip` fallbacks in `auth.test.js` and `userModel.test.js` never get a chance to apply.

### The test database has a lease lock

The hook takes a 5-minute lease on `later-test` (collection `__mocha_lock`) and wipes collections between suites. Two runs against the same database at the same time fail with "Another Mocha run is using later-test."

### Saving a place needs a replica set

`savePlaceToList` in `back-end/logic/savedPlaces.js` uses a MongoDB transaction, and `savedPlaces.test.js` exercises it. MongoDB only allows transactions on a replica set or sharded cluster. Atlas is a replica set; a default MongoDB container is not.

### Secrets

| Variable | Needed in CI? | Why |
| --- | --- | --- |
| `MONGODB_URI_TEST` | Yes, but not as a secret | Points at the MongoDB container: `mongodb://localhost:27017/later-test?replicaSet=rs0` |
| `JWT_SECRET` | No | `auth.test.js` and `test/helpers/authHeader.js` fall back to `"test-secret"` |
| `GOOGLE_PLACES_API_KEY` | No | `googlePlaces.test.js` and `createFlow.test.js` replace `fetch` and set a fake key |
| `MONGODB_URI` | No | Only `server.js` and `scripts/seed.js` read it, and the tests run neither against a real database |
| Front-end `VITE_*` | No | `vitest run` uses jsdom and mocked API calls |

All tests run without Google keys.

### event-logger.yml

The instructor's workflow is named "log github events", runs Python through its own Pipfile (`PIPENV_PIPFILE`), and uses the `COMMIT_LOG_API` secret. Each file in `.github/workflows/` runs as its own workflow, so a new file does not change it.

## Decision

**Use a throwaway MongoDB container, run as a single-node replica set.** A workflow step starts it with `docker run` so it can pass `--replSet rs0`, and the job sets `MONGODB_URI_TEST=mongodb://localhost:27017/later-test?replicaSet=rs0`. No repository secret, no Atlas network change, no shared state between runs.

**Not chosen: Atlas URI as a repository secret.** GitHub runners get a different IP each run, so Atlas would have to allow access from anywhere (`0.0.0.0/0`). CI would also share `later-test` with local runs, so a CI run and a teammate's `npm test` at the same time would fail one of them because of the lease lock.

This changes the assumption in #302 and #309 that `MONGODB_URI_TEST` would be a repository secret.

## Workflow outline (follow-up in #309)

A new file in `.github/workflows/`, with its own name (for example "CI"):

1. Trigger on every push to any branch and on every pull request, as the Sprint 4 instructions describe.
2. Check out the repo and set up Node 26 (same as the README).
3. Start the MongoDB container, run `rs.initiate` with the host `localhost:27017`, and wait until it is primary.
4. Install dependencies in `back-end/` and `front-end/`.
5. Run `npm test` in `back-end/` with `MONGODB_URI_TEST` set as above.
6. Run `npm run lint`, `npm test`, and `npm run build` in `front-end/`.

Rules for coexisting with `event-logger.yml`:

- Do not edit or rename `event-logger.yml`.
- Do not reuse or rename the `COMMIT_LOG_API` secret.
- Sharing the same triggers is fine; both workflows run side by side.

## Limitations

- No workflow file was added; this spike is the plan only.
- The replica set container has not been tried yet. The first workflow run in #309 will confirm it.
- Lockfiles are gitignored (`package-lock.json` in the root `.gitignore`), so CI would use `npm install` rather than `npm ci` until they are committed. Same follow-up as the Docker spike (#301).
- The team agreed that CI needs no repository secrets.