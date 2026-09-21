# Literature Review Generator — Phase 1 (COMPLETE: all modules)

Matches: Phase1_LiteratureReview_Blueprint_TRUE_FINAL.md
Auth + Projects testing history: SETUP_LOG_Phase1.md

## What's included — full Phase 1 pipeline

1. **auth** — register, email verify (code + link, dev-mode console fallback),
   login (lockout), forgot/reset password. **Tested and confirmed working.**
2. **projects** — CRUD, archive/unarchive, soft-delete, all userId-scoped.
   **Tested and confirmed working.**
3. **llm** — shared OpenRouter wrapper with retry/backoff + dev-mode stub
   response when `OPENROUTER_API_KEY` is empty (so everything below is
   testable without any AI cost or key).
4. **cost** — per-user monthly budget tracking/enforcement (`monthlyBudgetLimit`,
   `monthlyTokenUsed` on User). Blocks actions that would exceed budget.
5. **keywords** — `POST /projects/:id/keywords/generate` calls the LLM to
   produce categorized search keywords, stored on the project; editable via
   `PUT /projects/:id/keywords`.
6. **search** — `POST /projects/:id/search/fetch` pulls papers from Semantic
   Scholar using the saved keywords, with retry/backoff on rate limits.
7. **filter** — `POST /projects/:id/filter/run` runs the full pipeline:
   DOI dedup → year range filter → relevancy scoring → top-N selection.
   Every stage writes an `AuditLog` row (before/after counts + reason).
   Relevancy uses a **local TF-based text-similarity check** (no external
   embedding API) — intentionally labeled "internal" per the blueprint's
   academic-validity gap fix, not a claim of true semantic search.
   Triage endpoints: `GET /projects/:id/triage`, `PATCH /projects/:id/triage/:sourceId`.
8. **report** — `POST /projects/:id/report/generate` synthesizes a Tier 1/2/3
   (World/Asia/Nepal — classified by keyword heuristics) literature review via
   LLM, using only the finalized sources, with the audit table and the
   academic-integrity + legal disclaimers appended automatically.
   `GET /projects/:id/report/export.docx` downloads it as Word.

## NOT included (future phases)
- Next.js frontend (this is API-only; test via curl/Postman for now)
- Proposal/Thesis modules (Phase 2/3 — see blueprint section 8)
- Real embedding-based relevancy / pgvector RAG / chat Q&A (Phase 1.5+)

## Setup

```bash
npm i -g @nestjs/cli
nest new litreview-backend
cd litreview-backend
npm install @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt resend \
  prisma @prisma/client class-validator class-transformer @nestjs/mapped-types docx
npm install -D @types/bcrypt @types/passport-jwt

# IMPORTANT: pin Prisma to v6 — v7 breaks the datasource url syntax used here
npm uninstall prisma @prisma/client
npm install prisma@6 @prisma/client@6
```

Copy this repo's `src/` and `prisma/` into your fresh `nest new` project
(overwrite what's there), then:

```bash
cp .env.example .env
# fill in DATABASE_URL, JWT_SECRET at minimum

createdb litreview_db
npx prisma migrate dev --name add_keywords_and_pipeline

npm run start:dev
```

**Env vars used by the new modules (all optional for local testing):**
- `OPENROUTER_API_KEY` — leave empty to use dev-mode LLM stub responses
- `SEMANTIC_SCHOLAR_API_KEY` — optional, raises rate limits if set
- `MAX_MONTHLY_BUDGET` — not directly read; budget lives per-user in the DB
  (`monthlyBudgetLimit`, defaults to $5.00 — adjust via Prisma Studio or a
  future admin endpoint if needed)

## Full pipeline test sequence

```bash
TOKEN="<paste accessToken from /auth/login>"
PROJECT_ID="<paste id from POST /projects response>"

# 1. Generate keywords
curl -X POST http://localhost:3005/projects/$PROJECT_ID/keywords/generate \
  -H "Authorization: Bearer $TOKEN"

# 2. Fetch papers
curl -X POST http://localhost:3005/projects/$PROJECT_ID/search/fetch \
  -H "Authorization: Bearer $TOKEN"

# 3. Run filters (dedup, year range, relevancy, top-N)
curl -X POST http://localhost:3005/projects/$PROJECT_ID/filter/run \
  -H "Authorization: Bearer $TOKEN"

# 4. View triage list
curl http://localhost:3005/projects/$PROJECT_ID/triage \
  -H "Authorization: Bearer $TOKEN"

# 5. Generate report
curl -X POST http://localhost:3005/projects/$PROJECT_ID/report/generate \
  -H "Authorization: Bearer $TOKEN"

# 6. Download as Word doc
curl http://localhost:3005/projects/$PROJECT_ID/report/export.docx \
  -H "Authorization: Bearer $TOKEN" -o review.docx
```

## Known limitations (by design, for solo v1)
- Relevancy scoring is local TF-cosine, not true embeddings — good enough to
  rank/filter, explicitly not marketed as more than that.
- Tier classification (World/Asia/Nepal) is a keyword heuristic, not NLP —
  works for country-name mentions, will misclassify edge cases.
- No queue — search/report generation runs synchronously; a large
  `literatureCount` will make the request take longer to respond.


npm run start:dev - backuend
npm run dev: froent 