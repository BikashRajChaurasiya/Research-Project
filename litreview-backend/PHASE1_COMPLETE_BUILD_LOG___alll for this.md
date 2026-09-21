# PHASE 1 — COMPLETE BUILD & TEST LOG
## Literature Review Generator Backend (NestJS + PostgreSQL + Prisma)

> Status: **All 8 modules built and tested end-to-end, successfully.**
> Matches: `Phase1_LiteratureReview_Blueprint_TRUE_FINAL.md`

---

## 1. PROJECT INITIALIZATION

```bash
npm i -g @nestjs/cli
nest new litreview-backend
cd litreview-backend
```
(Package manager: **npm**)

```bash
npm install @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt resend \
  prisma @prisma/client class-validator class-transformer @nestjs/mapped-types docx
npm install -D @types/bcrypt @types/passport-jwt
```

**Critical: Prisma version pin.** Default `npm install prisma` pulls v7, which
breaks the `datasource { url = env(...) }` syntax used throughout this project.
```bash
npm uninstall prisma @prisma/client
npm install prisma@6 @prisma/client@6
```
Do not upgrade past v6 without migrating the schema config.

---

## 2. DATABASE SETUP (PostgreSQL, Homebrew, macOS)

```bash
psql --version                  # PostgreSQL 16.14 (Homebrew)
brew services list              # confirm postgresql@16 is "started"
createdb litreview_db
npx prisma migrate dev --name init
```

Working `.env` (peer auth, local dev):
```env
DATABASE_URL=postgresql://andminenepal@localhost:5432/litreview_db
JWT_SECRET=my-super-secret-jwt-key-change-later
PORT=3005
RESEND_API_KEY=
OPENROUTER_API_KEY=
SEMANTIC_SCHOLAR_API_KEY=
MAX_MONTHLY_BUDGET=5.0
```
**Note:** `.env` changes require a full manual restart (`Ctrl+C`, then
`npm run start:dev`) — watch mode does not reload environment variables.

---

## 3. MODULE 1 — AUTH (register, verify, login, forgot/reset password)

Fixes applied during build:
- `jwt.strategy.ts`: `secretOrKey: process.env.JWT_SECRET as string` (TS strict-null fix)
- `mail.service.ts`: dev-mode fallback — logs code + clickable verify link to
  console instead of crashing when `RESEND_API_KEY` is empty
- Added `GET /auth/verify-email-link` so the dev-mode link is clickable

### Tests — all passed

```bash
curl -X POST http://localhost:3005/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123","name":"Test"}'
# {"message":"Verification code sent to email","userId":"fe739080-..."}

curl -X POST http://localhost:3005/auth/verify-email \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","code":"352356"}'
# {"message":"Email verified successfully"}

curl -X POST http://localhost:3005/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'
# {"accessToken":"eyJ...","user":{"id":"fe739080-...","email":"test@example.com"}}

curl -X POST http://localhost:3005/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com"}'
# {"message":"If the email exists, a reset code was sent"}
```

---

## 4. MODULE 2 — PROJECTS (CRUD, archive, soft-delete, userId-scoped)

```bash
npm install @nestjs/mapped-types
```

### Tests — all passed

```bash
TOKEN="<accessToken from login>"

# Create
curl -X POST http://localhost:3005/projects \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"topic":"AI-based AAL for Left-behind Elderly Nepal","yearFrom":2019,"yearTo":2026,"literatureCount":25}'
# {"id":"e0dc9054-...","status":"DRAFT",...}

# Security check — no token must be rejected
curl -X POST http://localhost:3005/projects -H "Content-Type: application/json" -d '{"topic":"Test"}'
# {"message":"Unauthorized","statusCode":401}   ✅ guard works

# List — data isolation check
curl http://localhost:3005/projects -H "Authorization: Bearer $TOKEN"
# [ ...only this user's own project... ]         ✅ isolation works
```

---

## 5. SHARED SERVICES — LLM + COST

- `llm.service.ts`: wraps OpenRouter chat completions. **Dev-mode stub**:
  if `OPENROUTER_API_KEY` is empty, returns a placeholder response instead of
  crashing, so every downstream module is testable without any AI key or cost.
  Includes retry with exponential backoff (3 attempts) for real API calls.
- `cost.service.ts`: tracks `monthlyTokenUsed` vs `monthlyBudgetLimit` per user
  (default $5/month), blocks actions that would exceed budget.

No standalone endpoints — consumed internally by `keywords` and `report`.

---

## 6. MODULE 3 — KEYWORDS (AI-generated search terms)

Schema addition: `Project.keywordsJson String?`

```bash
npx prisma migrate dev --name add_keywords_and_pipeline
```

### Test — passed (dev-mode fallback confirmed working)

```bash
curl -X POST http://localhost:3005/projects/$PROJECT_ID/keywords/generate \
  -H "Authorization: Bearer $TOKEN"
# {"keywords":{"Core Concepts":["AI-based AAL for Left-behind Elderly Nepal"],"Geography":[],"Technology":[],"Demographics":[]}}
```
(This is the dev-mode fallback shape — real categorized keywords will appear
once `OPENROUTER_API_KEY` is set.)

---

## 7. MODULE 4 — SEARCH (paper fetching)

**Design change made during testing:** originally built against Semantic
Scholar, but its no-key rate limit was too strict for iterative testing, and
getting a key requires an institutional (non-Gmail) email and manual approval.
**Switched to OpenAlex** — same type of data (title, abstract, year, authors,
DOI, open-access status), **no registration, no API key, no email required**,
much more generous rate limits.

```bash
curl -X POST http://localhost:3005/projects/$PROJECT_ID/search/fetch \
  -H "Authorization: Bearer $TOKEN"
# {"fetched":50}   ✅ 50 real papers fetched from OpenAlex
```

Bug fixed along the way: retry loop could exhaust all attempts on repeated
429s without throwing, causing an unhelpful "Internal server error". Fixed to
throw a clear, actionable error message after all retries are exhausted.

---

## 8. MODULE 5 — FILTER (dedup, year range, relevancy, triage)

Relevancy scoring uses a **local TF-based cosine similarity** (see
`common/utils/text-similarity.ts`) — deliberately not a real embedding API,
consistent with the blueprint's "Internal Text-Similarity Check" gap fix
(avoids API cost/complexity, and doesn't overclaim semantic search).

### Test — passed, full pipeline confirmed

```bash
curl -X POST http://localhost:3005/projects/$PROJECT_ID/filter/run \
  -H "Authorization: Bearer $TOKEN"
# {"totalRawFetched":50,"afterDedup":50,"afterYearFilter":46,"afterRelevancy":11,"finalKept":11}

curl http://localhost:3005/projects/$PROJECT_ID/triage \
  -H "Authorization: Bearer $TOKEN"
# [ ...50 sources with relevancyScore, sorted, isFinalKept flags... ]

# Manually override a triage decision
curl -X PATCH http://localhost:3005/projects/$PROJECT_ID/triage/$SOURCE_ID \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"isFinalKept": false}'
```

**Note observed during testing:** because keyword generation was running in
dev-mode (no real AI), the search query was generic, so relevancy results
were topically noisy (e.g. unrelated medical papers ranked in the top 11).
This confirms the *pipeline mechanics* work correctly — the *content quality*
depends on real `OPENROUTER_API_KEY` + real Semantic Scholar/OpenAlex query
refinement, both of which are drop-in once a key is added.

---

## 9. MODULE 6 — REPORT (generation + docx export)

### Test — passed, including real file download

```bash
curl -X POST http://localhost:3005/projects/$PROJECT_ID/report/generate \
  -H "Authorization: Bearer $TOKEN"
# {"id":"1555d1ee-...","version":1,"contentMarkdown":"...","estimatedTokenCost":0.000708,...}

curl http://localhost:3005/projects/$PROJECT_ID/report/latest \
  -H "Authorization: Bearer $TOKEN"

curl http://localhost:3005/projects/$PROJECT_ID/report/export.docx \
  -H "Authorization: Bearer $TOKEN" -o review.docx
# 9,214 byte .docx file downloaded and opens correctly in Word   ✅
```

Report content included (confirmed in output):
- Academic-integrity + legal disclaimer banner (auto-prepended)
- Tier 1/2/3 section headers (World/Asia/Nepal, keyword-heuristic classified)
- Full audit trail table (RAW_FETCH → DEDUP → YEAR_FILTER → RELEVANCY → USER_LIMIT)
- Estimated cost line

Bugs fixed along the way:
- `npm install docx` was missing (`Cannot find module 'docx'`)
- `import { Response } from 'express'` → `import type { Response } from 'express'`
  (required by `isolatedModules` TypeScript setting)

---

## 10. FULL PIPELINE — ONE-SHOT TEST SEQUENCE

```bash
# 1. Register + verify (first time only)
curl -X POST http://localhost:3005/auth/register -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"yourpassword","name":"You"}'
# → check server console for [DEV MODE] verification code
curl -X POST http://localhost:3005/auth/verify-email -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","code":"<code from console>"}'

# 2. Login
TOKEN=$(curl -s -X POST http://localhost:3005/auth/login -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"yourpassword"}' | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)

# 3. Create project
PROJECT_ID=$(curl -s -X POST http://localhost:3005/projects \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"topic":"Your research topic","yearFrom":2019,"yearTo":2026,"literatureCount":25}' \
  | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)

# 4. Keywords
curl -X POST http://localhost:3005/projects/$PROJECT_ID/keywords/generate \
  -H "Authorization: Bearer $TOKEN"

# 5. Search
curl -X POST http://localhost:3005/projects/$PROJECT_ID/search/fetch \
  -H "Authorization: Bearer $TOKEN"

# 6. Filter
curl -X POST http://localhost:3005/projects/$PROJECT_ID/filter/run \
  -H "Authorization: Bearer $TOKEN"

# 7. Triage review
curl http://localhost:3005/projects/$PROJECT_ID/triage -H "Authorization: Bearer $TOKEN"

# 8. Report
curl -X POST http://localhost:3005/projects/$PROJECT_ID/report/generate \
  -H "Authorization: Bearer $TOKEN"

# 9. Download
curl http://localhost:3005/projects/$PROJECT_ID/report/export.docx \
  -H "Authorization: Bearer $TOKEN" -o review.docx
```

---

## 11. KEY DESIGN DECISIONS MADE DURING THIS BUILD (deviations from earlier drafts)

| Decision | Why |
|---|---|
| OpenAlex instead of Semantic Scholar | No registration/email/approval needed; Semantic Scholar's free tier rate-limited too aggressively for iterative solo testing |
| Local TF-cosine similarity instead of embeddings API | No extra API key/cost; matches the blueprint's "internal, not formal semantic search" disclaimer |
| Dev-mode stubs (mail + LLM) | Every module fully testable with zero external API keys — real keys are drop-in later, no code changes needed |
| Prisma pinned to v6 | v7 breaks the datasource URL syntax; v6 is stable and sufficient for this project's needs |
| No queue/Redis/WebSocket | Solo-feasibility — synchronous processing is simpler to build/debug/deploy for current scale |

---

## 12. NOT YET BUILT (next steps)

- Next.js frontend (backend is fully API-tested via curl only so far)
- Real `OPENROUTER_API_KEY` integration test (mechanics confirmed via dev-mode; content quality untested)
- Phase 2/3: Proposal + Thesis modules (design already documented in the blueprint, additive only)
