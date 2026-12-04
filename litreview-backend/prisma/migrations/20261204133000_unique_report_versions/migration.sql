WITH ranked AS (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "projectId" ORDER BY "createdAt", "id") AS "newVersion"
  FROM "ReportVersion"
)
UPDATE "ReportVersion" AS report
SET "version" = ranked."newVersion"
FROM ranked
WHERE report."id" = ranked."id";

CREATE UNIQUE INDEX "ReportVersion_projectId_version_key"
ON "ReportVersion"("projectId", "version");
