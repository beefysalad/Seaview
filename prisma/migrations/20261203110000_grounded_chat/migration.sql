-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN     "question_id" UUID;

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "attempt" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "draft" JSONB,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "retrieval" JSONB,
ADD COLUMN     "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_question_id_role_key" ON "chat_messages"("question_id", "role");

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "questions_one_pending_per_session"
ON "questions" ("session_id") WHERE "status" = 'PENDING';
CREATE INDEX "questions_pending_deadline" ON "questions" ("started_at") WHERE "status" = 'PENDING';
