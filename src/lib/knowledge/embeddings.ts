import OpenAI from "openai";
import { isTransientError } from "@/lib/observability/transient";
import { IngestionError } from "./pdf";

export type Embed = (texts: string[]) => Promise<number[][]>;
export const EMBEDDING_DIMENSIONS = 1536;
export const EMBEDDING_MODEL = "text-embedding-3-small";

export const embedTexts: Embed = async (texts) => {
  if (!process.env.OPENAI_API_KEY) throw new IngestionError("PDF indexing is not configured yet. Add the server's OpenAI API key, then upload again.", 503);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 45_000, maxRetries: 1 });
  const vectors: number[][] = [];
  try {
    for (let offset = 0; offset < texts.length; offset += 32) {
      const batch = texts.slice(offset, offset + 32);
      const response = await client.embeddings.create({ model: EMBEDDING_MODEL, input: batch, dimensions: EMBEDDING_DIMENSIONS, encoding_format: "float" });
      const ordered = [...response.data].sort((a, b) => a.index - b.index);
      if (ordered.length !== batch.length || ordered.some((item, i) => item.index !== i)) throw new Error("Invalid embedding response");
      vectors.push(...ordered.map((item) => item.embedding));
    }
    return vectors;
  } catch (error) {
    // Keep the transient/permanent distinction so the workflow can retry outages without failing the upload.
    throw new IngestionError("The indexing service is unavailable. Check the API key and quota, then upload again.", 502, isTransientError(error));
  }
};
