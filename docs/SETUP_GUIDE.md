# Setup guide

## 1. Prerequisites

- Node.js 20 or newer and npm (the lockfiles use lockfile version 3).
- PostgreSQL 14 or newer and a database/user that the backend can access.
- A terminal. The commands below use the shell appropriate to each operating system.
- OpenRouter credentials only for live AI generation. Resend credentials and a verified sender are needed for production email. Without Resend, the backend mail service prints verification/reset codes to its console in development.

The repository has no Docker or automated database provisioning configuration. PostgreSQL must be installed and started separately. The installed versions used to verify these instructions are **Not verified**.

## 2. Create the database

Create a database named `litreview_db` using your PostgreSQL tools. For example, if the local PostgreSQL role is your operating-system account:

**macOS/Linux**

```sh
createdb litreview_db
```

**Windows PowerShell** (with PostgreSQL `bin` on `PATH`):

```powershell
createdb -U postgres litreview_db
```

If your local setup requires a password or a different owner, configure that in PostgreSQL and use the matching credentials in `DATABASE_URL`. Do not put a real password in documentation or source control.

## 3. Configure the backend

Open a terminal in `litreview-backend`.

**macOS/Linux**

```sh
cp .env.example .env
```

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

Edit `.env` and set at least:

```dotenv
DATABASE_URL=postgresql://DB_USER:DB_PASSWORD@localhost:5432/litreview_db
JWT_SECRET=replace-with-a-random-secret-at-least-32-characters-long
API_KEY_ENCRYPTION_SECRET=replace-with-a-different-random-secret-at-least-32-characters
PORT=3005
FRONTEND_URL=http://localhost:3004
```

Use URL-encoded special characters in database credentials. Keep both secrets private. The encryption secret must remain stable to decrypt provider keys already saved in the database. Production startup requires `API_KEY_ENCRYPTION_SECRET` with at least 32 characters. `OPENROUTER_API_KEY` is optional and serves as the server-wide AI fallback; a user may instead provide a key in Settings. Resend variables are optional locally and required for production mail delivery. See comments and variable names in `.env.example` for the complete list.

## 4. Install, migrate, and start the backend

Run from `litreview-backend`:

```sh
npm ci
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

The API defaults to `http://localhost:3005`. Keep this terminal running. `migrate deploy` applies checked-in migrations; it does not create the PostgreSQL server or database itself.

## 5. Configure and start the frontend

In a second terminal, open `litreview-frontend` and create `.env.local` from `.env.local.example` (that example currently contains the local API URL).

**macOS/Linux**

```sh
cp .env.local.example .env.local
npm ci
npm run dev
```

**Windows PowerShell**

```powershell
Copy-Item .env.local.example .env.local
npm ci
npm run dev
```

Open `http://localhost:3004`. For another API address set `NEXT_PUBLIC_API_URL` in `.env.local` and restart the frontend. The backend must allow the frontend origin through `FRONTEND_URL`.

## 6. Check the API and use the application

Open `http://localhost:3005/health`. A healthy response is `{"status":"ok","database":"connected"}`. Then register in the frontend, retrieve the development verification code from the backend terminal (or use the configured mail provider), verify the email, and sign in. Add an OpenRouter key in Settings to use live AI generation.

## 7. Production commands

Backend, from `litreview-backend`:

```sh
npm ci
npx prisma migrate deploy
npx prisma generate
npm run build
npm run start:prod
```

Frontend, from `litreview-frontend`:

```sh
npm ci
npm run build
npm run start
```

Set `NEXT_PUBLIC_API_URL` to the deployed API address at frontend build time. Set the deployed frontend origin in backend `FRONTEND_URL`. Configure secrets and email delivery in the deployment environment, never in committed files.

## 8. Clean-copy check status

The setup steps above were compared with both READMEs, package scripts, environment examples, Prisma schema, and migrations. A clean-copy install was attempted but could not complete because an npm package was missing from the offline cache; live database setup remains **Not verified**. See [Testing](TESTING.md).
