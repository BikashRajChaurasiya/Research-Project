# Testing

## Available automated test

The backend `npm test` script first builds the NestJS application, then runs `test/health.controller.test.cjs` with Node's test runner. It checks a successful database probe and a simulated database outage. Run it from `litreview-backend`:

```sh
npm test
```

The frontend has `npm run lint` and `npm run build` scripts but no test script in its package manifest. The backend package also defines lint/build scripts. Note: backend `npm run lint` uses ESLint `--fix`, so it may modify source files.

## Manual smoke steps

1. Follow [Setup guide](SETUP_GUIDE.md) and start both apps.
2. Request `GET http://localhost:3005/health`. Expected: HTTP 200 and connected database JSON.
3. Register a new account, verify via the console code in local mail fallback, then sign in. Expected: verification confirmation and an access token.
4. Create a project. Expected: it appears on the dashboard and is scoped to the signed-in user.
5. Generate keywords, fetch sources, run filters, and toggle a triage decision. Expected: each action returns updated workflow data. Live provider-dependent results require configured access and are variable.
6. Generate a report, inspect versions, download PDF and DOCX. Expected: attachments open as the corresponding formats and are associated with the selected saved version.

## Results for this documentation pass

| Check | Expected | Actual |
| --- | --- | --- |
| Inspect backend/frontend scripts, schemas, environment examples, and active route files | Commands and features can be documented from source | Completed by source inspection |
| Run backend automated test suite | Build plus two health-controller tests pass | **Not verified**; tests were not run |
| Clean-copy dependency install | `npm ci` completes from the app lockfile | Attempted with `npm ci --offline` in a fresh archive of the committed project; blocked because `zwitch@2.0.4` was not cached. Network access was unavailable, so installation could not continue. |
| Apply migrations and run against live PostgreSQL | Setup completes and health endpoint reports connected | **Not verified**; no clean-copy database migration or live API run was completed |
| Exercise registration, OpenRouter, email delivery, workflow, PDF/DOCX end to end | User-visible flows complete | **Not verified** in this pass |

Historic build logs contain prior positive test notes, but they do not prove the current checkout passes those tests. Do not treat them as current test results.
