-- AlterTable
ALTER TABLE "document_versions" ADD COLUMN     "source_pdf" BYTEA;

-- Serialize uploads across app instances. A failed/timed-out job frees the slot.
CREATE UNIQUE INDEX "document_versions_one_processing"
ON "document_versions" ((true)) WHERE "status" = 'PROCESSING';
