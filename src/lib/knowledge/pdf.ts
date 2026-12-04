import { PDFParse } from "pdf-parse";
import { MAX_CHUNKS, MAX_PAGES, MAX_PDF_BYTES } from "./contracts";

export class IngestionError extends Error {
  constructor(message: string, public status = 422, public transient = false) { super(message); }
}

export function validatePdf(bytes: Uint8Array, filename: string) {
  if (!bytes.length || bytes.length > MAX_PDF_BYTES) throw new IngestionError("Choose a non-empty PDF up to 10 MB.", 400);
  if (!/\.pdf$/i.test(filename) || Buffer.from(bytes.subarray(0, 5)).toString() !== "%PDF-") {
    throw new IngestionError("The file is not a PDF. Export it as a PDF and try again.", 400);
  }
}

export type Chunk = { position: number; pageNumber: number; content: string };

export function chunkPages(pages: { num: number; text: string }[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const page of pages) {
    const text = page.text.replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    // Unicode code points avoid splitting surrogate pairs. 1,200 characters also
    // bounds worst-case token counts well below the embedding input limit.
    const chars = Array.from(text);
    for (let start = 0; start < chars.length; start += 1000) {
      chunks.push({ position: chunks.length, pageNumber: page.num, content: chars.slice(start, start + 1200).join("") });
      if (chunks.length > MAX_CHUNKS) throw new IngestionError("This PDF contains too much text. Upload a shorter hotel guide.");
      if (start + 1200 >= chars.length) break;
    }
  }
  if (!chunks.length) throw new IngestionError("No readable text was found. Upload a text-based PDF; scanned images need OCR first.");
  return chunks;
}

export async function extractChunks(bytes: Uint8Array): Promise<Chunk[]> {
  const parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false });
  try {
    const info = await parser.getInfo();
    if (info.total > MAX_PAGES) throw new IngestionError(`Upload a PDF with no more than ${MAX_PAGES} pages.`);
    const result = await parser.getText({ pageJoiner: "" });
    return chunkPages(result.pages);
  } catch (error) {
    if (error instanceof IngestionError) throw error;
    throw new IngestionError("This PDF could not be read. Upload an unlocked, text-based PDF.");
  } finally {
    await parser.destroy();
  }
}
