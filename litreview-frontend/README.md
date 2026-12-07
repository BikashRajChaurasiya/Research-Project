# LitReview Frontend

Responsive Next.js interface for the LitReview research workspace.

## Local setup

Requirements: Node.js 20+ and the backend/PostgreSQL services described in [`../litreview-backend/README.md`](../litreview-backend/README.md).

```bash
npm ci
```

Create `.env.local` with the backend URL:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:3005
```

Start the development server:

```bash
npm run dev
```

Open `http://localhost:3004`.

## Main routes

- `/register`, `/login`, `/forgot-password`, `/reset-password`: account lifecycle
- `/`: project dashboard, archive, restore, delete, and create projects
- `/projects/[id]`: keywords, OpenAlex search, manual imports, filtering, source review, literature reports, separate term-paper and thesis drafts, version history, and DOCX/PDF export
- `/settings`: provider key and model settings, plus monthly AI usage

## Production build

```bash
npm run lint
npm run build
npm run start
```

Set `NEXT_PUBLIC_API_URL` to the deployed API URL at build time, and add that frontend origin to the backend `FRONTEND_URL` setting.
