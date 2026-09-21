-- AlterTable
ALTER TABLE "User" ADD COLUMN     "openRouterApiKey" TEXT,
ADD COLUMN     "preferredModel" TEXT DEFAULT 'meta-llama/llama-3.1-8b-instruct:free';
