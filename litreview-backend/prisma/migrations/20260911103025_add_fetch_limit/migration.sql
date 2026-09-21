-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "fetchLimit" INTEGER NOT NULL DEFAULT 100;

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "preferredModel" SET DEFAULT 'meta-llama/llama-3.2-3b-instruct:free';
