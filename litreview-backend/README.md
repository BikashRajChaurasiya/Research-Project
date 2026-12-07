# LitReview Backend

NestJS and Prisma API for the LitReview research workspace. It provides account verification and recovery, per-user projects, OpenRouter assisted keyword and paper drafting, OpenAlex literature discovery, source triage, versioned DOCX export, and monthly AI usage tracking.

## Requirements

- Node.js 20 or newer and npm
- PostgreSQL 14 or newer
- An OpenRouter API key for AI features
- A Resend API key and verified sender for production email delivery

## Local setup

From this directory:

```bash
npm ci
cp .env.example .env
```

Set `DATABASE_URL`, a random `JWT_SECRET`, and a distinct random `API_KEY_ENCRYPTION_SECRET` of at least 32 characters in `.env`. Add `OPENROUTER_API_KEY` for a server-wide fallback, or save a personal key in Settings. Local development can print verification codes to the backend console when Resend is not configured.

Create the database, apply migrations, generate the Prisma client, and start the API:

```bash
createdb litreview_db
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

The API listens on `http://localhost:3005` by default.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Signs authentication tokens; use a long random value |
| `API_KEY_ENCRYPTION_SECRET` | Encrypts user OpenRouter keys stored in PostgreSQL; keep stable and back it up securely |
| `PORT` | API port, default `3005` |
| `FRONTEND_URL` | Comma-separated origins allowed by CORS |
| `PUBLIC_FRONTEND_URL` | Public frontend URL sent to OpenRouter |
| `PUBLIC_API_URL` | Public API URL used in verification links |
| `OPENROUTER_API_KEY` | Optional server key when a user has not saved a personal key |
| `RESEND_API_KEY` | Resend email API key; required for production account mail |
| `RESEND_FROM_EMAIL` | Verified sender address; required for production account mail |
| `OPENALEX_EMAIL` | Optional contact address for polite OpenAlex requests |

The default model is `openrouter/free`, which lets OpenRouter choose an available free chat model. The provider's free-model catalog changes over time, so use its live catalog if you prefer a specific model ID.

Do not commit `.env` or provider credentials. Keep the encryption secret stable; changing it makes existing encrypted user keys unreadable.

## Run the frontend

In another terminal, follow [`../litreview-frontend/README.md`](../litreview-frontend/README.md). The frontend uses port `3004` by default.

## Pipeline

1. Create a project with topic and year range.
2. Generate and edit search keywords.
3. Fetch scholarly records from OpenAlex or import citations manually / from pasted text.
4. Run reversible deduplication, year screening, and local text similarity ranking.
5. Review sources and select the evidence to include.
6. Generate a literature-based research paper draft, review its citations, and export any saved version to DOCX.
7. Generate separate term-paper and thesis drafts from the kept sources, review their APA citations and missing-information notices, and export saved versions to DOCX or PDF.

AI output is a draft. Search coverage depends on OpenAlex metadata, relevance ranking is local text similarity rather than semantic embeddings, and geographic tiers use title/abstract keyword heuristics. The application does not certify originality or replace researcher citation checks.

Thesis drafts do not include fabricated fieldwork. When no participant dataset is stored, findings remain explicitly pending and require an approved protocol, data collection, and researcher analysis.

## Useful commands

```bash
npm run build
npm run start:prod
npx prisma migrate status
```
