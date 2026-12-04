ALTER TABLE "User" ALTER COLUMN "preferredModel" SET DEFAULT 'openrouter/free';
UPDATE "User"
SET "preferredModel" = 'openrouter/free'
WHERE "preferredModel" IS NULL OR "preferredModel" = 'meta-llama/llama-3.2-3b-instruct:free';
