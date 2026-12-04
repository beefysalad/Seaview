export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PAGES = 100;
export const MAX_CHUNKS = 256;
export const INGESTION_TIMEOUT_MS = 900_000; // matches the ingestion workflow executionTimeout (900 s)
export type KnowledgeDocument = {
  id: string;
  filename: string;
  sizeBytes: number;
  status: "PROCESSING" | "READY" | "FAILED";
  active: boolean | null;
  error: string | null;
  createdAt: string;
  activatedAt: string | null;
  _count: { chunks: number };
  embeddedChunks?: number;
};
export type KnowledgeState = { active: KnowledgeDocument | null; latest: KnowledgeDocument | null };
