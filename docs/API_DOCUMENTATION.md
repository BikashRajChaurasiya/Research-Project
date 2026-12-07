# API documentation

Base URL for local development: `http://localhost:3005`. The Nest application has no global API prefix. JSON bodies use `Content-Type: application/json`. Protected routes require `Authorization: Bearer <accessToken>` from `POST /auth/login`. Routes marked public below do not require a token. All API paths and behavior here were read from active controllers and DTOs; response details not explicit in code are marked as implementation-dependent.

## Authentication

| Method and path | Access | Request | Success |
| --- | --- | --- | --- |
| `POST /auth/register` | Public | `{ "email": "person@example.com", "password": "at-least-8-chars", "name": "Optional" }` | `{ message, userId }`; code is sent or printed in development |
| `POST /auth/verify-email` | Public | `{ "email": "person@example.com", "code": "123456" }` | `{ message }` |
| `GET /auth/verify-email-link?email=...&code=...` | Public | Verification query values | Redirect to frontend `/login?verified=1` or `/login?verified=0` |
| `POST /auth/resend-verification` | Public | `{ "email": "person@example.com" }` | Generic `{ message }` |
| `POST /auth/login` | Public | `{ "email": "person@example.com", "password": "..." }` | `{ accessToken, user: { id, email, name } }` |
| `POST /auth/forgot-password` | Public | `{ "email": "person@example.com" }` | Generic `{ message }` |
| `POST /auth/reset-password` | Public | `{ "email": "...", "code": "123456", "newPassword": "..." }` | `{ message }` |

Registration email must be valid (max 254 characters); password length is 8–128; optional name max 100. Verification codes are six characters and expire after 10 minutes. Login locks after five failed attempts for 15 minutes. Reset codes also expire after 10 minutes.

## Health

| Method and path | Access | Success |
| --- | --- | --- |
| `GET /health` | Public | `{ "status": "ok", "database": "connected" }` |

Database failure returns HTTP 503 with `{ "status": "unavailable", "database": "disconnected" }`.

## Projects

All project routes require a token.

| Method and path | Request | Result |
| --- | --- | --- |
| `POST /projects` | `{ topic, author?, department?, university?, literatureCount?, fetchLimit?, yearFrom?, yearTo? }` | Created project record |
| `GET /projects` | — | Current user's non-deleted projects |
| `GET /projects/:id` | — | One owned project |
| `PATCH /projects/:id` | Any supported project fields | Updated project |
| `PATCH /projects/:id/archive` | — | Archived project |
| `PATCH /projects/:id/unarchive` | — | Restored project |
| `DELETE /projects/:id` | — | Soft-deletes project; returns updated record |

Topic is 3–500 characters. `literatureCount` is 5–100; `fetchLimit` is 20–100; year values are bounded by 1900 and current year + 2. Fields may have additional service-level checks.

## Research workflow

All routes in this table require a token and ownership of `:projectId`.

| Method and path | Request | Result |
| --- | --- | --- |
| `POST /projects/:projectId/keywords/generate` | Empty body | Generated keyword groups |
| `GET /projects/:projectId/keywords` | — | Stored keyword groups |
| `PUT /projects/:projectId/keywords` | `{ "keywords": ... }` | Saved keyword groups |
| `POST /projects/:projectId/search/fetch` | Empty body | Fetch count and any failed queries |
| `POST /projects/:projectId/sources/import-structured` | `{ "items": [...] }` | `{ imported }` |
| `POST /projects/:projectId/sources/import-text` | `{ "text": "citation text" }` | `{ imported }` |
| `POST /projects/:projectId/filter/run` | Empty body | Stage counts from filtering |
| `GET /projects/:projectId/triage` | — | Sources with ranking and keep state |
| `PATCH /projects/:projectId/triage/:sourceId` | `{ "isFinalKept": true }` | Updated source |

Filtering includes DOI deduplication, configured year bounds, local text similarity, and user triage. Sources without DOI cannot be DOI-deduplicated.

## Reports

All routes require a token and project ownership.

| Method and path | Request | Result |
| --- | --- | --- |
| `POST /projects/:projectId/report/generate` | Empty body | Newly saved report version |
| `GET /projects/:projectId/report/latest` | — | Latest report version |
| `GET /projects/:projectId/report/versions` | — | Versions newest first |
| `GET /projects/:projectId/report/export.docx?version=N` | Optional positive integer version | DOCX attachment; defaults to latest |
| `GET /projects/:projectId/report/export.pdf?version=N` | Optional positive integer version | PDF attachment; defaults to latest |

## Term papers and thesis drafts

These document types are saved independently from literature-review report versions. All routes require a token and ownership of the project. `:type` is `TERM_PAPER` or `THESIS`.

| Method and path | Request | Result |
| --- | --- | --- |
| `POST /projects/:projectId/academic-documents/:type/generate` | Empty body | New saved version generated from kept sources |
| `GET /projects/:projectId/academic-documents/:type/latest` | — | Latest saved version of that document type |
| `GET /projects/:projectId/academic-documents/:type/versions` | — | Versions newest first |
| `GET /projects/:projectId/academic-documents/:type/export.docx?version=N` | Optional positive integer version | DOCX attachment; defaults to latest |
| `GET /projects/:projectId/academic-documents/:type/export.pdf?version=N` | Optional positive integer version | PDF attachment; defaults to latest |

Generation requires at least one kept source and uses at most the 60 highest-ranked kept records. The model must cite with source markers; the API resolves those markers to author-year citations and constructs references only from the corresponding source metadata. Unknown or missing citation markers prevent saving. Author, year, journal, and DOI metadata still require researcher verification. Thesis generation marks empirical findings as pending because the project has no field-data store.

## Settings and usage

All routes require a token.

| Method and path | Request | Result |
| --- | --- | --- |
| `GET /settings/usage` | — | `{ used, limit, remaining, cycleResetsAt }` |
| `GET /settings/api-key` | — | API key configured status (secret is not returned) |
| `PUT /settings/api-key` | `{ "apiKey": "<provider-key>" }` | Save confirmation |
| `POST /settings/api-key/test` | `{ "apiKey": "<provider-key>" }` | Provider validation result |
| `DELETE /settings/api-key` | — | Remove confirmation |
| `GET /settings/model` | — | Current model preference |
| `PUT /settings/model` | `{ "model": "provider/model-id" }` | Save confirmation and model |

API key must be at least 20 characters; model at least 3. Keys are encrypted in storage using `API_KEY_ENCRYPTION_SECRET`.

## Errors and status codes

NestJS returns JSON error responses. Exact message wording can vary by service/provider.

| HTTP status | Meaning / common cause |
| --- | --- |
| 400 | DTO validation, malformed values, invalid/expired code, missing workflow prerequisites, budget exceeded, or invalid report version |
| 401 | Missing/invalid JWT, bad credentials, unverified account, or locked account |
| 403 | Resource belongs to another user |
| 404 | Project, source, or report version not found |
| 409 | Duplicate email registration |
| 502 | Unreadable upstream response or upstream gateway failure |
| 503 | Database health failure, provider unavailable, or exhausted search retries |
| 500 | Unexpected server error; inspect backend logs for the underlying exception |

Validation errors can include a `message` array. Other exception bodies commonly include `statusCode`, `message`, and `error`. Do not assume every service uses an identical body.
