import { MAX_PDF_BYTES, INGESTION_TIMEOUT_MS } from "@/lib/knowledge/contracts";
import { IngestionError } from "@/lib/knowledge/pdf";
import {
  createUpload,
  failUpload,
  knowledgeState,
} from "@/lib/knowledge/service";

export const maxDuration = 240;

export async function GET() {
  try {
    return Response.json(await knowledgeState(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: "Unable to load the knowledge base. Try again." },
      { status: 503 },
    );
  }
}

async function readUpload(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data"))
    throw new IngestionError("Upload one PDF using the file field.", 400);
  const limit = MAX_PDF_BYTES + 32_768;
  if (Number(request.headers.get("content-length")) > limit)
    throw new IngestionError("Choose a PDF up to 10 MB.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new IngestionError("Choose a PDF to upload.", 400);
  const parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new IngestionError("Choose a PDF up to 10 MB.", 413);
    }
    parts.push(value);
  }
  let form: FormData;
  try {
    form = await new Response(Buffer.concat(parts), {
      headers: { "Content-Type": request.headers.get("content-type")! },
    }).formData();
  } catch {
    throw new IngestionError(
      "The upload could not be read. Choose the PDF again.",
      400,
    );
  }
  const files = form.getAll("file");
  if (
    files.length !== 1 ||
    !(files[0] instanceof File) ||
    [...form.keys()].some((key) => key !== "file")
  )
    throw new IngestionError("Choose exactly one PDF.", 400);
  return files[0];
}

export async function POST(request: Request) {
  let id: string | undefined;
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      throw new IngestionError(
        "Upload the PDF from this site's admin page.",
        403,
      );
    const url = process.env.N8N_INGEST_WEBHOOK_URL;
    const secret = process.env.INGESTION_SECRET;
    if (!url || !secret)
      throw new IngestionError(
        "PDF processing is not configured. Set up the ingestion workflow first.",
        503,
      );
    const file = await readUpload(request);
    const version = await createUpload(
      new Uint8Array(await file.arrayBuffer()),
      file.name,
    );
    id = version.id;
    try {
      const result = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Ingestion-Secret": secret,
        },
        body: JSON.stringify({ versionId: id }),
        signal: AbortSignal.timeout(INGESTION_TIMEOUT_MS),
      });
      if (!result.ok) throw new Error("Workflow unavailable");
      const output = await result.json();
      if (output.ok !== true) throw new Error("Workflow failed");
    } catch {
      await failUpload(
        id,
        "Processing did not finish. Check the workflow and upload again.",
      );
    }
    const state = await knowledgeState();
    if (state.active?.id === id) return Response.json(state, { status: 201 });
    return Response.json(
      {
        ...state,
        error:
          state.latest?.id === id
            ? state.latest.error
            : "Processing failed. Upload again.",
      },
      { status: 422 },
    );
  } catch (error) {
    const message =
      error instanceof IngestionError
        ? error.message
        : "The upload could not be saved. Try again.";
    if (id) await failUpload(id, message).catch(() => {});
    return Response.json(
      { error: message },
      { status: error instanceof IngestionError ? error.status : 500 },
    );
  }
}
