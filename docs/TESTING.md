# Testing

## Automated checks

The backend `npm test` script builds the NestJS application, runs all Jest unit tests under `src` (including citation, thesis-safety, and date-filter tests), and runs the Node tests for health checks and DOCX/PDF exports. Run it from `litreview-backend`:

```sh
npm test
```

The frontend has `npm run lint` and `npm run build` scripts but no separate frontend test suite. Backend lint is a repository-wide, non-mutating static check. Run lint from each app directory.

Academic-document citation helpers have focused Jest coverage. Run it from `litreview-backend` with:

```sh
node node_modules/jest/bin/jest.js --runInBand modules/academic-documents/academic-document.utils.spec.ts modules/academic-documents/academic-documents.service.spec.ts
```

## Manual smoke steps

1. Follow [Setup guide](SETUP_GUIDE.md) and start both apps.
2. Request `GET http://localhost:3005/health`. Expected: HTTP 200 and connected database JSON.
3. Register a new account, verify via the console code in local mail fallback, then sign in. Expected: verification confirmation and an access token.
4. Create a project. Expected: it appears on the dashboard and is scoped to the signed-in user.
5. Generate keywords, fetch sources, run filters, and toggle a triage decision. Expected: each action returns updated workflow data. Live provider-dependent results require configured access and are variable.
6. Generate a report, inspect versions, download PDF and DOCX. Expected: attachments open as the corresponding formats and are associated with the selected saved version.
7. Keep source records and generate a term paper and thesis from the project page. Expected: separate version histories, in-text APA citations mapped to kept sources, only cited-source references, and working DOCX/PDF exports. The thesis must label absent field results as pending.

## Latest verification

| Check | Expected | Actual |
| --- | --- | --- |
| Backend build and automated tests | Build, Jest unit tests, exports, and health checks pass | **Pass**: 3 Jest suites / 16 tests and 4 Node tests |
| Academic-document feature lint | Changed module and app module lint cleanly | **Pass** |
| Frontend lint | ESLint completes without findings | **Pass** |
| Frontend production build | Next.js production build completes | **Pass** |
| Backend production start | `npm run start:prod` starts the compiled app and health returns a connected database | **Pass** |
| Prisma schema validation | Schema is valid | **Pass** |
| Dependency advisories | No known dependency advisories | **Frontend: 0**; backend full audit reports 23 (19 moderate, 4 high). The high findings are in Prisma 6 CLI/config dependencies; npm offers a Prisma 7 major upgrade, which would require a separate Prisma migration. |
| Repository-wide backend lint | No source lint findings | **Pass** |
| Apply migrations and run against live PostgreSQL | Migration deploys and health endpoint connects | **Pass**: schema is current; health returned connected; authenticated project/source/thesis-version API smoke passed and temporary records were removed |
| Exercise provider-backed features end to end | Auth, OpenAlex, OpenRouter, mail, workflow, and exports complete | **Not verified**: OpenAlex/OpenRouter/Resend require external services and configured credentials |
