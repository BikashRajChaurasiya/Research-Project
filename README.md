# LitReview

LitReview is a web application for organizing literature review research. It combines a Next.js interface with a NestJS API, PostgreSQL storage through Prisma, OpenAlex discovery, optional OpenRouter assisted writing, and downloadable DOCX/PDF report exports.

## Features visible in the code

- Account registration, email verification, login, password recovery, and JWT protected API routes.
- Per-user research projects, archive/restore, source import, discovery, filtering, triage, and report versions.
- OpenAlex paper search and local text-similarity ranking.
- Optional OpenRouter model and API-key settings, with a monthly usage estimate.
- PDF and DOCX exports of saved report versions.
- Separate, versioned term-paper and thesis drafts with source-based APA citations and PDF/DOCX exports. Thesis chapters requiring field data remain clearly pending until verified results are supplied.

Generated academic text is a draft and should be checked by a researcher. Search and ranking depend on metadata and local text similarity.

## Technology

Node.js 20+, npm, Next.js 16, React 19, NestJS 11, TypeScript, PostgreSQL 14+, Prisma 6, PDFKit, and DOCX tooling. Exact resolved JavaScript dependency versions are recorded in each app's `package-lock.json`.

## Documentation

- [Setup guide](docs/SETUP_GUIDE.md)
- [Project structure](docs/PROJECT_STRUCTURE.md)
- [API documentation](docs/API_DOCUMENTATION.md)
- [Database reference](docs/DATABASE.md)
- [Bug fixes and known history](docs/BUG_FIXES.md)
- [PDF reports](docs/PDF_REPORT.md)
- [Testing](docs/TESTING.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Change log](docs/CHANGELOG.md)

Start with the [setup guide](docs/SETUP_GUIDE.md). Backend and frontend each also have a local README.
