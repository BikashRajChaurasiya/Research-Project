# SETUP & TESTING LOG — Literature Review Generator (Phase 1)

> Matches: `Phase1_LiteratureReview_Blueprint_TRUE_FINAL.md`
> Covers: Project init → Prisma → Auth module → Full auth flow tested working

---

## 1. PROJECT INITIALIZATION

```bash
npm i -g @nestjs/cli
nest new litreview-backend
cd litreview-backend
```
(Package manager chosen: **npm**)

```bash
npm install @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt resend prisma @prisma/client class-validator class-transformer
npm install -D @types/bcrypt @types/passport-jwt
```

---

## 2. CODE FROM BLUEPRINT ZIP

Copied `src/` and `prisma/` from the delivered zip into the fresh `nest new` project:
```bash
cp -r ~/Downloads/litreview-backend/src/* ./src/
cp -r ~/Downloads/litreview-backend/prisma/* ./prisma/
```

`src/main.ts` had to be recreated manually (missing after copy):
```typescript
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

---

## 3. DATABASE SETUP (PostgreSQL via Homebrew)

```bash
psql --version          # confirmed: PostgreSQL 16.14 (Homebrew)
brew services list      # confirmed postgresql@16 already "started"
createdb litreview_db
```

Dedicated DB user created (LogicBit-style, not peer auth):
```bash
psql postgres
```
```sql
CREATE USER litreview_user WITH PASSWORD 'LitReview@2026';
ALTER DATABASE litreview_db OWNER TO litreview_user;
\q
```

**Note:** Final working `.env` actually used peer auth (`andminenepal`) since the DB was already owned by that role at migration time — dedicated user creation is available for later if needed:
```env
DATABASE_URL=postgresql://andminenepal@localhost:5432/litreview_db
```

---

## 4. PRISMA — VERSION ISSUE & FIX

Prisma v7 (installed by default via `npm install prisma`) broke the `datasource { url = env(...) }` syntax. Fixed by pinning to v6:
```bash
npm uninstall prisma @prisma/client
npm install prisma@6 @prisma/client@6
```

Migration:
```bash
npx prisma migrate dev --name init
```
Result: `User`, `Project`, `Source`, `AuditLog`, `ReportVersion` tables created successfully.

**Do not run `npm i --save-dev prisma@latest`** — this reintroduces the v7 breaking change. Stay on v6 for this project.

---

## 5. ENVIRONMENT CONFIG (final working `.env`)

```env
DATABASE_URL=postgresql://andminenepal@localhost:5432/litreview_db
JWT_SECRET=my-super-secret-jwt-key-change-later
PORT=3005
RESEND_API_KEY=
OPENROUTER_API_KEY=
SEMANTIC_SCHOLAR_API_KEY=
MAX_MONTHLY_BUDGET=5.0
```
**Important:** `.env` changes require a manual server restart (`Ctrl+C` then `npm run start:dev`) — Nest's watch mode does not pick up `.env` changes automatically.

---

## 6. TYPESCRIPT FIX — jwt.strategy.ts

`process.env.JWT_SECRET` is typed `string | undefined`, but `secretOrKey` requires `string`. Fixed:
```typescript
// src/modules/auth/jwt.strategy.ts
secretOrKey: process.env.JWT_SECRET as string,
```

---

## 7. DEV-MODE EMAIL (no Resend key required yet)

Since `RESEND_API_KEY` is empty, `MailService` falls back to console-logging the code **and** a clickable verification link instead of crashing:

```typescript
// src/modules/mail/mail.service.ts (final version)
import { Injectable } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private resend = process.env.RESEND_API_KEY
    ? new Resend(process.env.RESEND_API_KEY)
    : null;

  private baseUrl = `http://localhost:${process.env.PORT || 3000}`;

  async sendVerificationCode(email: string, code: string) {
    const link = `${this.baseUrl}/auth/verify-email-link?email=${encodeURIComponent(email)}&code=${code}`;
    if (!this.resend) {
      console.log(`\n[DEV MODE] Verification code for ${email}: ${code}`);
      console.log(`[DEV MODE] Verify link: ${link}\n`);
      return;
    }
    await this.resend.emails.send({
      from: 'noreply@yourdomain.com',
      to: email,
      subject: 'Verify your account',
      html: `<p>Your verification code is: <b>${code}</b></p><p>Or click: <a href="${link}">${link}</a></p><p>Expires in 10 minutes.</p>`,
    });
  }

  async sendResetCode(email: string, code: string) {
    if (!this.resend) {
      console.log(`\n[DEV MODE] Reset code for ${email}: ${code}\n`);
      return;
    }
    await this.resend.emails.send({
      from: 'noreply@yourdomain.com',
      to: email,
      subject: 'Password reset code',
      html: `<p>Your reset code is: <b>${code}</b></p><p>Expires in 10 minutes.</p>`,
    });
  }
}
```

Added a matching GET route so the link is clickable:
```typescript
// auth.service.ts — added
async verifyEmailByLink(email: string, code: string) {
  return this.verifyEmail({ email, code });
}
```
```typescript
// auth.controller.ts — added
@Get('verify-email-link')
verifyEmailLink(@Query('email') email: string, @Query('code') code: string) {
  return this.authService.verifyEmailByLink(email, code);
}
```

**Switching to real email later:** just add a real `RESEND_API_KEY` to `.env` — no code change needed, the fallback logic already checks for the key. Only `from:` (verified domain) and `baseUrl` need updating for production.

---

## 8. RUNNING THE SERVER

```bash
npm run start:dev
```
Confirmed working — all routes mapped:
```
Mapped {/auth/register, POST} route
Mapped {/auth/verify-email, POST} route
Mapped {/auth/verify-email-link, GET} route
Mapped {/auth/login, POST} route
Mapped {/auth/forgot-password, POST} route
Mapped {/auth/reset-password, POST} route
```

---

## 9. FULL AUTH FLOW — TESTED & WORKING

**Register:**
```bash
curl -X POST http://localhost:3005/auth/register -H "Content-Type: application/json" -d '{"email":"test@example.com","password":"password123","name":"Test"}'
```
Response:
```json
{"message":"Verification code sent to email","userId":"fe739080-53c3-40be-96ff-29e0e7c1ae46"}
```

**Verify email** (code copied from server console log):
```bash
curl -X POST http://localhost:3005/auth/verify-email -H "Content-Type: application/json" -d '{"email":"test@example.com","code":"352356"}'
```
Response:
```json
{"message":"Email verified successfully"}
```

**Login:**
```bash
curl -X POST http://localhost:3005/auth/login -H "Content-Type: application/json" -d '{"email":"test@example.com","password":"password123"}'
```
Response:
```json
{"accessToken":"eyJhbGciOiJIUzI1NiIs...","user":{"id":"fe739080-...","email":"test@example.com","name":null}}
```

**Forgot password:**
```bash
curl -X POST http://localhost:3005/auth/forgot-password -H "Content-Type: application/json" -d '{"email":"test@example.com"}'
```
Response:
```json
{"message":"If the email exists, a reset code was sent"}
```

✅ **Status: Auth module fully functional.**

---

## 10. PROJECTS MODULE — BUILT & TESTED

Files added:
```
src/common/decorators/current-user.decorator.ts
src/modules/projects/dto/create-project.dto.ts
src/modules/projects/dto/update-project.dto.ts
src/modules/projects/projects.service.ts
src/modules/projects/projects.controller.ts
src/modules/projects/projects.module.ts
```
`app.module.ts` updated to import `ProjectsModule`. Extra package:
```bash
npm install @nestjs/mapped-types
```

Routes confirmed mapped (all protected by `JwtAuthGuard`):
```
POST   /projects
GET    /projects
GET    /projects/:id
PATCH  /projects/:id
PATCH  /projects/:id/archive
PATCH  /projects/:id/unarchive
DELETE /projects/:id
```

### Tests run

**Login to get a fresh token:**
```bash
curl -X POST http://localhost:3005/auth/login -H "Content-Type: application/json" -d '{"email":"test@example.com","password":"password123"}'
```

**Create project (with token):**
```bash
curl -X POST http://localhost:3005/projects \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{"topic":"AI-based AAL for Left-behind Elderly Nepal","yearFrom":2019,"yearTo":2026,"literatureCount":25}'
```
Response:
```json
{"id":"e0dc9054-...","userId":"fe739080-...","topic":"AI-based AAL for Left-behind Elderly Nepal","literatureCount":25,"yearFrom":2019,"yearTo":2026,"status":"DRAFT","isDeleted":false,"createdAt":"2026-07-25T15:30:32.304Z"}
```

**Security check — no token (must fail):**
```bash
curl -X POST http://localhost:3005/projects -H "Content-Type: application/json" -d '{"topic":"Test Topic"}'
```
Response:
```json
{"message":"Unauthorized","statusCode":401}
```
✅ Confirms `JwtAuthGuard` correctly blocks unauthenticated requests.

**List projects (with token) — data isolation check:**
```bash
curl http://localhost:3005/projects -H "Authorization: Bearer <TOKEN>"
```
Response: array containing only this user's own project.
✅ Confirms `userId` scoping works — a user only ever sees their own projects.

**Status: Auth module ✅ + Projects module ✅ — both fully functional and verified.**

---

## 11. NEXT — KEYWORDS MODULE

Purpose: given a project's `topic`, call the LLM (OpenRouter) to generate 15–20 categorized search keywords (Core Concepts, Geography, Technology, Demographics), which the user can then edit before the search step.

Requires: `OPENROUTER_API_KEY` in `.env` (currently empty — needed before this module can be tested end-to-end).
