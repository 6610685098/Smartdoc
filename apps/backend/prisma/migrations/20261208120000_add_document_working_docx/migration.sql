ALTER TABLE "documents"
ADD COLUMN "working_docx" BYTEA,
ADD COLUMN "editor_revision" INTEGER NOT NULL DEFAULT 0;
