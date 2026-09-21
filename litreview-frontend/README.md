# Literature Review Generator — Frontend (Next.js)

Talks to the Phase 1 backend (`litreview-backend`) over its REST API.

## Pages
- `/login`, `/register` — auth (register includes the email-verification step)
- `/` — dashboard: list your projects, create a new one
- `/projects/[id]` — the full pipeline for one project: generate keywords →
  fetch papers → run filters → review/triage sources → generate report →
  download .docx
- `/settings` — save your own OpenRouter API key + model preference (per-user,
  matches the backend's `/settings` endpoints)

## Setup

```bash
npx create-next-app@latest litreview-frontend --typescript --tailwind --app --no-src-dir=false --import-alias "@/*"
```
(Or just copy this folder's contents into a fresh `create-next-app` project —
overwrite `src/app`, add `src/lib`.)

```bash
cd litreview-frontend
npm install
cp .env.local.example .env.local
```

Make sure `NEXT_PUBLIC_API_URL` in `.env.local` points at your running backend
(default `http://localhost:3005`).

```bash
npm run dev
```

Open http://localhost:3000 — register, verify (check the backend's console
for the dev-mode code if you haven't set up Resend), then create a project
and walk through the pipeline.

## Design

Field-notebook / academic-paper aesthetic (not the generic cream+terracotta
AI look): cool paper-grey background, deep ink-navy text, petrol-teal as the
primary action color, muted gold for eyebrows/labels. Serif headings (Source
Serif 4 falling back to Georgia), sans body (Inter).

## Notes

- No global state library — each page fetches what it needs directly via
  `src/lib/api.ts`, which reads the JWT from `localStorage`.
- The docx download button does an authenticated `fetch` + blob download
  (a plain `<a href>` can't attach the Authorization header).
- Matches the backend's per-user AI settings model: each person (e.g. each
  student in a group) logs in and sets their own OpenRouter key.
