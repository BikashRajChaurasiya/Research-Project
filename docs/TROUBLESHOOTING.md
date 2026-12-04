# Troubleshooting

## API will not start

1. Confirm `litreview-backend/.env` exists and has `DATABASE_URL` and a `JWT_SECRET` of at least 32 characters.
2. In production, set `API_KEY_ENCRYPTION_SECRET` to a different stable secret of at least 32 characters.
3. Confirm PostgreSQL is running, the database exists, and the connection URL matches its credentials.
4. Run `npx prisma migrate deploy` and `npx prisma generate` from `litreview-backend`.
5. Restart Nest after changing environment variables.

## `/health` responds with 503

The endpoint runs `SELECT 1` through Prisma. Check database service status, `DATABASE_URL`, network access, database existence and role permissions, then retry.

## Frontend cannot reach the API

1. Ensure backend is listening on the expected `PORT` (default 3005).
2. Ensure frontend `NEXT_PUBLIC_API_URL` points to that API, then restart/rebuild frontend because it is public build-time configuration.
3. Add the frontend origin to backend `FRONTEND_URL` and restart backend.
4. Check browser developer tools for the exact network or CORS response.

## Registration returns an error

- HTTP 409 means the email already exists.
- A verification delivery failure can leave an unverified account. Inspect backend logs and use resend verification after its one-minute cooldown.
- Ensure the backend database is healthy and migrations are applied.
- For the undocumented historical registration 500, its precise cause is **Not verified**; use the server log rather than assuming a cause. See [Bug fixes](BUG_FIXES.md).

## Verification or reset code is missing

Without Resend configuration, the current mail service logs codes in the backend terminal. With Resend, verify `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and sender-domain configuration. Codes expire after 10 minutes; resend requests are throttled.

## AI generation reports missing/invalid key

Add a valid OpenRouter key in Settings or configure the server fallback `OPENROUTER_API_KEY`. Use Settings API-key test. Check provider connectivity, model identifier, monthly usage limit, and `API_KEY_ENCRYPTION_SECRET` stability if a previously stored key cannot decrypt.

## Search does not return sources

Generate or save keywords first. Confirm network access to OpenAlex and check backend logs. A 503 indicates search retries were exhausted; retry later and inspect `failedQueries` in the response. Search metadata and provider limits can change.

## PDF/DOCX download fails

Confirm a report version exists and the signed-in user owns the project. Use a positive integer `version` when selecting history. For PDF, check that backend dependencies including PDFKit and Noto Sans fonts installed successfully. The frontend rejects empty or non-PDF responses; inspect API response and backend logs.

## Dependency installation or build errors

Run `npm ci` in the failing app directory, confirm Node.js 20+, and avoid changing Prisma major versions outside a planned schema/config migration. Do not delete lockfiles to work around installation errors. See [Setup guide](SETUP_GUIDE.md).
