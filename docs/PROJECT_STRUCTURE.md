# Project structure

The application root contains two independent npm applications.

| Path | Purpose |
| --- | --- |
| `litreview-backend/` | NestJS API, PostgreSQL access, integrations, and report generation |
| `litreview-backend/src/main.ts` | API startup, environment checks, CORS, validation, and port |
| `litreview-backend/src/app.module.ts` | Root module and feature module wiring |
| `litreview-backend/src/modules/` | Auth, projects, keywords, search, sources, filtering, settings, usage, and reports |
| `litreview-backend/src/common/` | JWT guard/decorator and shared crypto, similarity, and export utilities |
| `litreview-backend/src/prisma/` | Prisma service and database client lifecycle |
| `litreview-backend/prisma/schema.prisma` | PostgreSQL models and relations |
| `litreview-backend/prisma/migrations/` | Ordered SQL schema changes |
| `litreview-backend/test/` | Node test for health controller behavior |
| `litreview-backend/.env.example` | Safe backend variable template; copy to ignored `.env` |
| `litreview-frontend/` | Next.js browser application |
| `litreview-frontend/src/app/` | Routes: dashboard, auth, settings, and project workspace |
| `litreview-frontend/src/components/` | Shared site header and footer |
| `litreview-frontend/src/lib/api.ts` | HTTP client for backend endpoints |
| `litreview-frontend/src/lib/errors.ts` | UI error formatting |
| `litreview-frontend/.env.local.example` | Frontend API URL template |
| `docs/` | Project setup, behavior, API, data, fixes, testing, PDF, and change history |
| `README.md` | Project-level entry point and documentation links |

Each app has its own `package.json` and lockfile; run npm commands from that app's directory. `litreview-backend/raw_files/` contains archived source/material and is not the active runtime tree.
