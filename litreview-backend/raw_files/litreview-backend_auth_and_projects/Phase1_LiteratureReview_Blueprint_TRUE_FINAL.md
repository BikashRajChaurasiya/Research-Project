# PHASE 1 BLUEPRINT (TRUE FINAL): AI Literature Review Generator

> Multi-user (friend group), Solo-buildable, Gap-fixed, Academic-integrity-aware system.
> Scope: Phase 1 = Literature Review Generator only. Proposal/Thesis modules extend this later — no rebuild.

---

## 1. TECH STACK

| Layer | Technology |
|---|---|
| Backend | NestJS 10+ |
| Frontend | Next.js (App Router) |
| Database | PostgreSQL + pgvector |
| ORM | Prisma |
| Auth | JWT + bcrypt (own implementation, no third-party auth service) |
| Email | Resend (verification codes, password reset) |
| Queue | ❌ None in v1 — synchronous processing |
| LLM | OpenRouter (single provider) |
| Export | `docx` (NPM) |

---

## 2. ALL GAPS FIXED (Full History)

| Category | Gap | Fix |
|---|---|---|
| Legal | Paywalled PDF access | Full-text RAG only if `isOpenAccess=true`; else abstract-only + disclaimer |
| Academic validity | Arbitrary thresholds, misleading "originality score" | Thresholds labeled "user-adjustable"; renamed to "Internal Text-Similarity Check (not plagiarism detection)" |
| Academic integrity | No user-facing warning about AI limitations | Disclaimer banner on every report export |
| Data quality | Licensed Impact Factor/Quartile data | Manual optional field only, not auto-fetched |
| Cost | No spend control | `MAX_MONTHLY_BUDGET` per user + pre-search cost estimate |
| Technical | No retry/error handling | 3x retry w/ exponential backoff on all external calls |
| Solo feasibility | BullMQ/Redis/WebSocket overhead | Removed; synchronous v1, queue added later only if needed |
| Multi-user | No isolation | `userId` scoping enforced via NestJS Guard on every query |
| Multi-user | No role complexity needed yet | Single `USER` role; `role` field left extensible for future |
| Auth | No email verification | 6-digit code, 10-min expiry, blocks login until verified |
| Auth | No password reset | Forgot-password flow via emailed reset code |
| Auth | Weak security defaults | bcrypt hashing, 5-attempt login lockout (15 min) |
| Operations | No backup plan | Rely on hosting provider's daily auto-backup (Railway/Supabase) |
| Operations | Shared external API rate limits | Retry-after handling + user-facing wait message |
| Data safety | Hard delete risk | Soft-delete (`isDeleted`, `deletedAt`) instead of real delete |
| Search scope | No year range | `yearFrom`/`yearTo` on Project, enforced in filter stage |

---

## 3. DATABASE SCHEMA (Prisma — Final)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id                  String    @id @default(uuid())
  email               String    @unique
  passwordHash        String
  name                String?
  role                String    @default("USER") // extensible for future roles
  isVerified          Boolean   @default(false)
  verificationCode    String?
  verificationExpiry  DateTime?
  resetCode           String?
  resetCodeExpiry     DateTime?
  failedLoginAttempts Int       @default(0)
  lockedUntil         DateTime?
  monthlyTokenUsed    Float     @default(0)
  monthlyBudgetLimit  Float     @default(5.0) // USD
  createdAt           DateTime  @default(now())
  projects            Project[]
}

model Project {
  id              String     @id @default(uuid())
  userId          String
  user            User       @relation(fields: [userId], references: [id])
  topic           String
  author          String?
  department      String?
  university      String?
  literatureCount Int        @default(20) // capped at 100 in validation
  yearFrom        Int?
  yearTo          Int?
  status          String     @default("DRAFT") // DRAFT, KEYWORDS_READY, FETCHING, FILTERED, REPORT_READY, ARCHIVED
  isDeleted       Boolean    @default(false)
  deletedAt       DateTime?
  createdAt       DateTime   @default(now())
  sources         Source[]
  auditLogs       AuditLog[]
  reports         ReportVersion[]
}

model Source {
  id             String   @id @default(uuid())
  projectId      String
  project        Project  @relation(fields: [projectId], references: [id])
  doi            String?
  title          String
  authors        String?
  year           Int?
  journal        String?
  abstract       String?
  isOpenAccess   Boolean  @default(false)
  relevancyScore Float?
  isFinalKept    Boolean  @default(false)
  manualQuartile String?  // optional, user-entered
}

model AuditLog {
  id          String   @id @default(uuid())
  projectId   String
  project     Project  @relation(fields: [projectId], references: [id])
  stage       String   // RAW_FETCH, DEDUP, YEAR_FILTER, QUALITY, RELEVANCY, USER_LIMIT
  totalBefore Int?
  totalAfter  Int?
  reason      String?
  createdAt   DateTime @default(now())
}

model ReportVersion {
  id                 String   @id @default(uuid())
  projectId          String
  project            Project  @relation(fields: [projectId], references: [id])
  version            Int
  contentMarkdown    String
  estimatedTokenCost Float?
  createdAt          DateTime @default(now())
}
```

```sql
-- pgvector, added when RAG step is implemented
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES "Source"(id) ON DELETE CASCADE,
  chunk_text TEXT,
  embedding vector(1536)
);
```

---

## 4. MODULE STRUCTURE

```text
backend/src/
├── modules/
│   ├── auth/        (register, verify-email, login, forgot/reset password)
│   ├── projects/    (CRUD, archive, soft-delete — all userId-scoped)
│   ├── keywords/    (AI keyword generation)
│   ├── search/      (Semantic Scholar fetch)
│   ├── filter/      (dedup, year range, quality, relevancy)
│   ├── rag/         (pgvector embeddings — added when needed)
│   ├── report/      (report + docx export + disclaimer)
│   └── cost/        (per-user token tracking, budget enforcement)
├── common/
│   └── guards/auth.guard.ts   (enforces req.user.id on every request)
├── prisma/schema.prisma
└── main.ts
```

---

## 5. ENVIRONMENT VARIABLES

```env
DATABASE_URL=postgresql://user:pass@host:5432/litreview_db
JWT_SECRET=...
RESEND_API_KEY=...
OPENROUTER_API_KEY=...
SEMANTIC_SCHOLAR_API_KEY=...
MAX_MONTHLY_BUDGET=5.0
```

---

## 6. FULL WORKFLOW (End-to-End)

**A. Authentication**
1. Register (email + password) → account created unverified → 6-digit code emailed (10-min expiry)
2. Verify → account activated
3. Login → blocked if unverified or locked (5 failed attempts = 15-min lock)
4. Forgot password → reset code emailed → new password set

**B. Literature Review Pipeline (per project, all scoped to logged-in user)**
1. **Setup** — topic, author, dept, university, literature count (max 100), year range
2. **Keywords** — AI suggests 15–20, user edits
3. **Fetch** — Semantic Scholar search; raw results logged
4. **Filter** — dedup (DOI) → year range → open-access/quality check; each stage logged with counts + reason
5. **Relevancy** — pgvector cosine similarity scoring, top-N kept per `literatureCount`
6. **Triage** — user reviews table, checks/unchecks sources, confirms
7. **Report** — AI drafts Tier 1/2/3 (World/Asia/Nepal) review with citations, audit table, legal disclaimer, academic-integrity disclaimer
8. **Export** — `.docx` download; cost summary shown

**C. Project Management**
- Dashboard lists all of a user's own projects only
- Archive (hide from active list) or soft-delete (recoverable) at any time
- Multiple independent projects/searches allowed, no limit

---

## 7. UI WIREFRAMES (Text — real screenshots only possible after build)

**Dashboard (`/`)**
```
┌─────────────────────────────────────────┐
│  My Projects              [+ New Project]│
├─────────────────────────────────────────┤
│ ● Nepali Migration & AAL   [REPORT_READY]│
│ ● Women Employment Exit    [FETCHING]    │
│ ● (archived) Old Draft     [ARCHIVED]    │
└─────────────────────────────────────────┘
```

**Setup (`/project/[id]/setup`)**
```
Topic: [________________________]
Author / Dept / University: [___] [___] [___]
Year Range: [2015] to [2026]
Literature Count: [20 ▼]
[ Generate Keywords ]
```

**Triage (`/project/[id]/triage`)**
```
┌──┬─────────────────────┬────────┬──────┬───────┐
│✔ │ Title                │ Journal│ Year │ Score │
├──┼─────────────────────┼────────┼──────┼───────┤
│☑ │ AI and Elderly Care..│ J.Geron│ 2024 │ 0.89  │
│☑ │ Migration & Wellbeing│ Pop.Rev│ 2023 │ 0.81  │
│☐ │ Unrelated topic paper│ Misc   │ 2019 │ 0.66  │
└──┴─────────────────────┴────────┴──────┴───────┘
[ Finalize Sources ]
```

**Report (`/project/[id]/report`)**
```
⚠ AI-generated draft — verify citations before submission.

# Literature Review: [Topic]
## Tier 1: Worldwide
...
## Audit Trail
Fetched 150 → Year filter 100 → Dedup 90 → Relevancy 20 kept
## Cost: $0.42 estimated

[ Download .docx ]
```

---

## 8. PHASE 2/3 PREVIEW (Proposal + Thesis — Additive Only, Not Built Yet)

Documented here for future reference; not part of Phase 1 build.

```prisma
model Proposal {
  id              String   @id @default(uuid())
  userId          String
  user            User     @relation(fields: [userId], references: [id])
  title           String
  templateId      String?
  contentMarkdown String?
  status          String   @default("DRAFT")
  createdAt       DateTime @default(now())
  linkedReviews   ProposalReviewLink[]
  thesis          Thesis?
}

model ProposalReviewLink {
  id         String   @id @default(uuid())
  proposalId String
  proposal   Proposal @relation(fields: [proposalId], references: [id])
  projectId  String   // links to a Phase-1 Literature Review Project
  project    Project  @relation(fields: [projectId], references: [id])
  @@unique([proposalId, projectId])
}

model Thesis {
  id         String   @id @default(uuid())
  proposalId String   @unique // 1 proposal -> 1 thesis
  proposal   Proposal @relation(fields: [proposalId], references: [id])
  userId     String
  user       User     @relation(fields: [userId], references: [id])
  title      String
  status     String   @default("DRAFT")
  createdAt  DateTime @default(now())
}

model ProposalTemplate {
  id           String @id @default(uuid())
  name         String // "TU 17-point", "Standard"
  sectionsJson String
}
```

**Design rules agreed:**
- Only `REPORT_READY` reviews are selectable when building a proposal (quality gate).
- Selection UI: searchable checkbox list (title, year, source count).
- On selection, system auto-drafts the proposal's "Related Literature" section from the linked reviews — fully editable, not locked (keeps the academic-integrity disclaimer principle: AI drafts, researcher finalizes).
- Output format is template-driven (`ProposalTemplate`), not hardcoded, so new formats (TU 17-point, others) can be added without code changes.
- Proposal → Thesis is strictly 1:1.
- Each topic area (e.g. Population vs Migration) gets its own independent Proposal — reviews and proposals are not forced together across unrelated topics.
- Dashboard shows, per review: which proposal (if any) it's linked to, or "No proposal yet" if unused. Pulled via a simple query: reviews with no matching `ProposalReviewLink` row.
- All of this is additive — zero changes to Phase 1's `User`, `Project`, `Source`, `Auth` tables.

---

## 9. NEXT STEP

Build order: **Auth module first** — every other module depends on `userId` scoping — then `projects`, then the pipeline modules in sequence.

Ready to start with the `auth` module code?
