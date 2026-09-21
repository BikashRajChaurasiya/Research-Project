# Literature Review Generator — Phase 1 (Auth + Projects, tested working)

Matches: Phase1_LiteratureReview_Blueprint_TRUE_FINAL.md
Full setup/debug history: SETUP_LOG_Phase1.md

## What's included (both fully tested and working)
- **Auth module**: register, email verification (code + clickable link, dev-mode
  console logging when no RESEND_API_KEY is set), login (with 5-attempt lockout),
  forgot/reset password, JWT guard + strategy
- **Projects module**: create/list/get/update/archive/unarchive/soft-delete,
  all routes protected by JwtAuthGuard, all queries scoped to the logged-in user
- Prisma schema: User, Project, Source, AuditLog, ReportVersion
- Mail service (Resend, with automatic dev-mode fallback)

## What's NOT included yet (next steps per blueprint)
- `keywords` module (needs OPENROUTER_API_KEY)
- `search`, `filter`, `rag`, `report`, `cost` modules
- Next.js frontend

## Setup (verified working sequence)

```bash
npm i -g @nestjs/cli
nest new litreview-backend
cd litreview-backend
npm install @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt resend prisma @prisma/client class-validator class-transformer @nestjs/mapped-types
npm install -D @types/bcrypt @types/passport-jwt
```

**Important — Prisma version:** the default `npm install prisma` pulls v7, which
breaks the `datasource { url = env(...) }` syntax used here. Pin to v6:
```bash
npm uninstall prisma @prisma/client
npm install prisma@6 @prisma/client@6
```
Do not upgrade to v7 later without migrating the schema config — stick to v6.

Copy this repo's `src/` and `prisma/` into your fresh `nest new` project
(overwrite what's there), then:

```bash
cp .env.example .env
# edit .env with real DATABASE_URL, JWT_SECRET, etc.

# create the database (adjust to your local Postgres setup)
createdb litreview_db

npx prisma migrate dev --name init
npm run start:dev
```

**Note:** `.env` changes require a manual restart (`Ctrl+C` then `npm run start:dev`
again) — Nest's watch mode does not reload environment variables automatically.

## Tested endpoints

**Auth:**
```bash
curl -X POST http://localhost:3005/auth/register -H "Content-Type: application/json" -d '{"email":"test@example.com","password":"password123","name":"Test"}'
curl -X POST http://localhost:3005/auth/verify-email -H "Content-Type: application/json" -d '{"email":"test@example.com","code":"123456"}'
curl -X POST http://localhost:3005/auth/login -H "Content-Type: application/json" -d '{"email":"test@example.com","password":"password123"}'
curl -X POST http://localhost:3005/auth/forgot-password -H "Content-Type: application/json" -d '{"email":"test@example.com"}'
```

**Projects (replace `<TOKEN>` with the accessToken from login):**
```bash
curl -X POST http://localhost:3005/projects -H "Content-Type: application/json" -H "Authorization: Bearer <TOKEN>" -d '{"topic":"My Research Topic","yearFrom":2019,"yearTo":2026,"literatureCount":25}'
curl http://localhost:3005/projects -H "Authorization: Bearer <TOKEN>"
```

## Next
`keywords` module — takes a project's topic, calls OpenRouter to generate
15-20 categorized search keywords. Requires `OPENROUTER_API_KEY` in `.env`.
