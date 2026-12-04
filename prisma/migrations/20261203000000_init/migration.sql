CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE "documents" (
  "id" BIGSERIAL NOT NULL,
  "content" TEXT NOT NULL,
  "embedding" VECTOR(1536),
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "chat_logs" (
  "id" BIGSERIAL NOT NULL,
  "question" TEXT NOT NULL,
  "retrieved_ids" BIGINT[] NOT NULL DEFAULT '{}',
  "answer" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_logs_pkey" PRIMARY KEY ("id")
);
