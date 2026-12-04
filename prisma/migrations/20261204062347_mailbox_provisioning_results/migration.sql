-- AlterTable
ALTER TABLE "mailboxes" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "external_id" TEXT,
ADD COLUMN     "provisioned_at" TIMESTAMP(3);
