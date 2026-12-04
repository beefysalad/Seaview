import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { activateVersion, embedVersion, extractVersion, failUpload } from "@/lib/knowledge/service";
import { isTransientError } from "@/lib/observability/transient";
import { log } from "@/lib/observability/log";
import { IngestionError } from "@/lib/knowledge/pdf";

export const maxDuration = 240;
const input = z.object({ versionId: z.uuid() });
const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request, context: { params: Promise<{ stage: string }> }) {
  const expected = process.env.INGESTION_SECRET;
  const actual = request.headers.get("x-ingestion-secret");
  if (!expected || !actual || !timingSafeEqual(digest(expected), digest(actual))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { stage } = await context.params;
  if (!["extract", "embed", "activate", "fail"].includes(stage)) return Response.json({ error: "Unknown stage" }, { status: 404 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid version ID" }, { status: 400 });
  const { versionId } = parsed.data;
  if (stage === "fail") {
    await failUpload(versionId, "PDF processing failed. Upload the file again.");
    return Response.json({ ok: true, stage });
  }
  try {
    if (stage === "extract") await extractVersion(versionId);
    if (stage === "activate") await activateVersion(versionId);
    if (stage === "embed") {
      const { remaining } = await embedVersion(versionId);
      return Response.json({ ok: true, versionId, stage, remaining });
    }
    return Response.json({ ok: true, versionId, stage });
  } catch (error) {
    // Outages are retryable by n8n; the stages are idempotent, so keep the upload PROCESSING.
    if (isTransientError(error)) {
      log("warn", "ingestion.stage_transient", { versionId, stage, error });
      return Response.json({ ok: false, transient: true, versionId, stage }, { status: 503 });
    }
    const message = error instanceof IngestionError ? error.message : "PDF processing failed. Upload the file again.";
    await failUpload(versionId, message);
    // Expected ingestion failures remain data so n8n can return the final result.
    return Response.json({ ok: false, versionId, stage, error: message });
  }
}
