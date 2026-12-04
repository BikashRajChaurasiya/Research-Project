# Change log

This is a chronological record of project implementation from checked-in build notes and Git history, followed by this documentation work. It is not a claim that each historical feature was retested today.

1. Initialized separate NestJS backend and Next.js frontend; selected npm.
2. Added Prisma/PostgreSQL models for users, projects, sources, pipeline audit, and report versions.
3. Added authentication, email verification, password recovery, JWT protection, and per-user projects.
4. Pinned Prisma to v6 after the setup log reported a Prisma v7 datasource configuration incompatibility.
5. Added local development mail fallback and verification links.
6. Added project keywords, source search, filtering, triage, and audit history. Search provider changed to OpenAlex per build log.
7. Added OpenRouter integration, user key/model settings, encrypted key storage, and monthly usage guardrails.
8. Added Markdown report generation and versioned DOCX export.
9. Added historical fixes for OpenAlex retry exhaustion, account registration error handling, and retaining unverified accounts when email delivery fails.
10. Added monthly budget-cycle, fetch-limit, source-origin, dynamic-model, and unique report-version migrations.
11. Added authenticated PDF rendering and browser download for saved report versions.
12. Added project-root `README.md` and this documentation set based on current source inspection. Application code was not changed for this documentation task.

For commit-level detail, run `git log --oneline` in the project root. A deeper per-file historical record is retained in `litreview-backend/SETUP_LOG_Phase1.md` and `litreview-backend/PHASE1_COMPLETE_BUILD_LOG___alll for this.md`.
