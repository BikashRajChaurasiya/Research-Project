# Database

The backend uses PostgreSQL through Prisma. The authoritative schema is `litreview-backend/prisma/schema.prisma`; migration SQL is under `litreview-backend/prisma/migrations/`. Fields below list model fields as declared in Prisma, with `?` meaning nullable and defaults shown where present.

## Tables

### User

`id` (UUID primary key), `email` (unique), `passwordHash`, `name?`, `role` (default `USER`), `isVerified` (false), `verificationCode?`, `verificationExpiry?`, `resetCode?`, `resetCodeExpiry?`, `failedLoginAttempts` (0), `lockedUntil?`, `monthlyTokenUsed` (0), `monthlyBudgetLimit` (5.0), `monthlyBudgetResetAt` (now), `openRouterApiKey?` (encrypted value), `preferredModel?` (default `openrouter/free`), `createdAt` (now).

One user owns many projects. Passwords are bcrypt hashes; provider keys are encrypted by application code.

### Project

`id` (UUID primary key), `userId` (foreign key), `topic`, `author?`, `department?`, `university?`, `literatureCount` (20), `fetchLimit` (100), `yearFrom?`, `yearTo?`, `keywordsJson?`, `status` (`DRAFT`), `isDeleted` (false), `deletedAt?`, `createdAt` (now).

Each project belongs to one user and has many sources, audit logs, and report versions.

### Source

`id` (UUID primary key), `projectId` (foreign key), `doi?`, `title`, `authors?`, `year?`, `journal?`, `abstract?`, `isOpenAccess` (false), `relevancyScore?`, `isFinalKept` (false), `manualQuartile?`, `origin` (`AUTO_SEARCH`).

Each source belongs to one project. Sources may originate from automated search or manual import.

### AuditLog

`id` (UUID primary key), `projectId` (foreign key), `stage`, `totalBefore?`, `totalAfter?`, `reason?`, `createdAt` (now). Each audit entry belongs to one project and records pipeline stages.

### ReportVersion

`id` (UUID primary key), `projectId` (foreign key), `version`, `contentMarkdown`, `estimatedTokenCost?`, `createdAt` (now). The pair `(projectId, version)` is unique. Each version belongs to one project.

### AcademicDocument

`id` (UUID primary key), `projectId` (foreign key), `type` (`TERM_PAPER` or `THESIS`), `version`, `contentMarkdown`, `estimatedTokenCost?`, `createdAt` (now). The tuple `(projectId, type, version)` is unique so term-paper and thesis version histories remain separate. The generator cites only kept project sources and leaves thesis findings pending when no study data exist.

## Relationships

```text
User 1 ── * Project 1 ── * Source
                     ├── * AuditLog
                     ├── * ReportVersion
                     └── * AcademicDocument
```

The Prisma schema declares foreign keys; the initial migration uses `ON DELETE RESTRICT` for related rows. The application soft-deletes projects by setting deletion fields. PostgreSQL database name, user and connection settings come from `DATABASE_URL`.

## Migrations

1. From `litreview-backend`, run `npx prisma migrate deploy` to apply committed SQL to an existing database.
2. Run `npx prisma generate` after install/migration so the generated client matches the schema.
3. Use `npx prisma migrate status` to inspect migration state.

This repository does not declare a seed script. Do not manually edit the Prisma migration history table to resolve migration errors.
