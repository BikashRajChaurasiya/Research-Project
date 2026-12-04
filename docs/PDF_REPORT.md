# PDF reports

## How generation and download work

1. The user generates a report through `POST /projects/:projectId/report/generate`. The backend stores Markdown in a `ReportVersion` row.
2. The frontend requests `GET /projects/:projectId/report/export.pdf`; an optional positive `version` query selects an older saved report. With no version, the latest is used.
3. The backend checks JWT authentication and project ownership, retrieves the stored Markdown, and passes it to `markdownToPdfStream`.
4. PDFKit produces an A4 document. The controller streams it with `Content-Type: application/pdf`, attachment disposition, and `Cache-Control: private, no-store`.
5. The frontend receives a Blob, rejects an empty or non-PDF response, then triggers a browser download. If automatic download fails after generation, the page offers a separate download action.

The filename is based on a sanitized topic and report date on the server. Browser naming may use the project topic and current date. Content is generated from the saved version, not regenerated during download.

## Formatting behavior

The renderer handles Markdown headings (up to three levels), paragraphs, basic emphasis removal, links as their visible text, bullet/numbered lists, blockquotes, pipe tables, and embedded PNG/JPEG data URLs. It registers Noto Sans fonts for Latin, Devanagari, Greek, and Cyrillic text. It adds a title, generated date, and page footer with page count.

## Customization

1. Edit `litreview-backend/src/common/utils/markdown-to-pdf.ts` to adjust page size, margins, typography, table layout, Markdown parsing, or footer/header.
2. Edit `litreview-backend/src/modules/report/report.controller.ts` to change response headers or filename rules.
3. Edit the project page PDF download function in `litreview-frontend/src/app/projects/[id]/page.tsx` to change browser-side naming or download feedback.
4. Keep fonts installed as package dependencies and verify license/coverage before adding a font. Existing bundled font paths are resolved from `@fontsource/noto-sans`.
5. After changes, follow the PDF checks in [Testing](TESTING.md). PDF visual output beyond the code paths described here is **Not verified** in this documentation pass.
