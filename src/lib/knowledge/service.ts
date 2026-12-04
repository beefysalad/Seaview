import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { INGESTION_TIMEOUT_MS } from "./contracts";
import { extractChunks, IngestionError, validatePdf } from "./pdf";
import { EMBEDDING_DIMENSIONS, embedTexts, type Embed } from "./embeddings";

const publicSelect = {
  id: true, filename: true, sizeBytes: true, status: true, active: true,
  error: true, createdAt: true, activatedAt: true, _count: { select: { chunks: true } },
} as const;
const expired = () => new Date(Date.now() - INGESTION_TIMEOUT_MS);

export async function expireJobs() {
  await db.documentVersion.updateMany({ where: { status: "PROCESSING", createdAt: { lt: expired() } }, data: { status: "FAILED", error: "Processing timed out. Please upload the PDF again." } });
}

export async function knowledgeState() {
  await expireJobs();
  const [active, latest] = await db.$transaction([
    db.documentVersion.findFirst({ where: { active: true }, select: publicSelect }),
    db.documentVersion.findFirst({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: publicSelect }),
  ]);
  // Progress for the admin UI: embedded vs total chunks of the in-flight version.
  const progress = latest?.status === "PROCESSING" ? await embeddingCounts(latest.id) : null;
  return { active, latest: latest && progress ? { ...latest, embeddedChunks: progress.embedded } : latest };
}

export async function createUpload(bytes: Uint8Array, filename: string) {
  validatePdf(bytes, filename);
  await expireJobs();
  try {
    return await db.documentVersion.create({ data: {
      filename: filename.replace(/[\x00-\x1f\x7f/\\]/g, "_").slice(0, 200),
      storageKey: `postgres:${randomUUID()}`, sizeBytes: bytes.length, sourcePdf: new Uint8Array(bytes),
    }, select: publicSelect });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      throw new IngestionError("Another PDF is processing. Wait for it to finish, then try again.", 409);
    }
    throw error;
  }
}

export async function failUpload(id: string, message: string) {
  await db.documentVersion.updateMany({ where: { id, status: "PROCESSING" }, data: { status: "FAILED", error: message } });
}

async function processingVersion(id: string) {
  await expireJobs();
  const version = await db.documentVersion.findUnique({ where: { id } });
  if (!version) throw new IngestionError("The uploaded PDF was not found.", 404);
  if (version.status === "FAILED") throw new IngestionError(version.error ?? "Processing failed. Upload again.");
  return version;
}

export async function extractVersion(id: string) {
  const version = await processingVersion(id);
  if (version.status === "READY") return;
  if (!version.sourcePdf) throw new IngestionError("The PDF source is missing. Upload it again.");
  const chunks = await extractChunks(version.sourcePdf);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM document_versions WHERE id = ${id}::uuid FOR UPDATE`;
    const current = await tx.documentVersion.findUniqueOrThrow({ where: { id } });
    if (current.status !== "PROCESSING" || current.createdAt < expired()) throw new IngestionError("Processing expired. Upload again.");
    // Webhook retries must not delete already embedded chunks.
    if (await tx.documentChunk.count({ where: { versionId: id } })) return;
    await tx.documentChunk.createMany({ data: chunks.map((chunk) => ({ ...chunk, versionId: id })) });
  });
}

export const EMBED_BATCH_SIZE = 32;

export function validVectors(vectors: number[][], expected: number) {
  return vectors.length === expected && vectors.every((v) => v.length === EMBEDDING_DIMENSIONS && v.every((n) => Number.isFinite(n)) && v.some((n) => n !== 0));
}

export async function embeddingCounts(id: string) {
  const [counts] = await db.$queryRaw<{ total: bigint; embedded: bigint }[]>`SELECT count(*) AS total, count(embedding) AS embedded FROM document_chunks WHERE version_id = ${id}::uuid`;
  return { total: Number(counts.total), embedded: Number(counts.embedded) };
}

// Embeds at most one batch of still-missing chunks per call and returns how many remain.
// Safe to retry: already embedded chunks are skipped, and the version stays PROCESSING until activateVersion.
export async function embedVersion(id: string, embed: Embed = embedTexts, batchSize = EMBED_BATCH_SIZE): Promise<{ remaining: number }> {
  const version = await processingVersion(id);
  if (version.status === "READY") return { remaining: 0 };
  const pending = await db.$queryRaw<{ id: string; content: string }[]>`SELECT id, content FROM document_chunks WHERE version_id = ${id}::uuid AND embedding IS NULL ORDER BY position ASC LIMIT ${batchSize}`;
  if (!pending.length) {
    const { total } = await embeddingCounts(id);
    if (!total) throw new IngestionError("No extracted text is available. Upload the PDF again.");
    return { remaining: 0 };
  }
  const vectors = await embed(pending.map((chunk) => chunk.content));
  if (!validVectors(vectors, pending.length)) throw new IngestionError("The indexing service returned invalid data. Upload again.");
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM document_versions WHERE id = ${id}::uuid FOR UPDATE`;
    const current = await tx.documentVersion.findUniqueOrThrow({ where: { id } });
    if (current.status !== "PROCESSING" || current.createdAt < expired()) throw new IngestionError("Processing expired. Upload again.");
    for (let i = 0; i < pending.length; i++) {
      await tx.$executeRaw`UPDATE document_chunks SET embedding = ${JSON.stringify(vectors[i])}::vector WHERE id = ${pending[i].id}::uuid`;
    }
  }, { timeout: 30_000 });
  const { total, embedded } = await embeddingCounts(id);
  return { remaining: total - embedded };
}

export async function activateVersion(id: string) {
  await db.$transaction(async (tx) => {
    // Serialize activation and protect against a late callback after failure.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904)::text`;
    await tx.$queryRaw`SELECT id FROM document_versions WHERE id = ${id}::uuid FOR UPDATE`;
    const version = await tx.documentVersion.findUniqueOrThrow({ where: { id } });
    if (version.status === "READY") return; // A retry must not reactivate an old version.
    if (version.status !== "PROCESSING" || version.createdAt < expired()) throw new IngestionError("Processing expired. Upload again.");
    const [counts] = await tx.$queryRaw<{ total: bigint; embedded: bigint }[]>`SELECT count(*) AS total, count(embedding) AS embedded FROM document_chunks WHERE version_id = ${id}::uuid`;
    if (!counts.total || counts.total !== counts.embedded) throw new IngestionError("Indexing is incomplete. Upload the PDF again.");
    await tx.documentVersion.updateMany({ where: { active: true }, data: { active: null } });
    await tx.documentVersion.update({ where: { id }, data: { status: "READY", active: true, activatedAt: new Date(), error: null } });
  });
}
