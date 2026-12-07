CREATE TYPE "AcademicDocumentType" AS ENUM ('TERM_PAPER', 'THESIS');

CREATE TABLE "AcademicDocument" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "type" "AcademicDocumentType" NOT NULL,
    "version" INTEGER NOT NULL,
    "contentMarkdown" TEXT NOT NULL,
    "estimatedTokenCost" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AcademicDocument_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AcademicDocument_projectId_type_version_key"
    ON "AcademicDocument"("projectId", "type", "version");

CREATE INDEX "AcademicDocument_projectId_type_createdAt_idx"
    ON "AcademicDocument"("projectId", "type", "createdAt");

ALTER TABLE "AcademicDocument"
    ADD CONSTRAINT "AcademicDocument_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
