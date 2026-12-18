ALTER TABLE "documents" ADD COLUMN "status_before_trash" "DocumentStatus";

-- Older status updates could set TRASH without recording a deletion timestamp.
UPDATE "documents" SET "deleted_at" = "updated_at"
WHERE "status" = 'TRASH' AND "deleted_at" IS NULL;
