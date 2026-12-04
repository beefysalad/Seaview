-- Prisma migrations create application tables; this enables pgvector at container startup.
CREATE EXTENSION IF NOT EXISTS vector;
