import { trustedWorkflow } from "@/lib/chat/http";
import { log } from "@/lib/observability/log";
import { sweepStuckWork } from "@/lib/maintenance";

export async function POST(request: Request) {
  if (!trustedWorkflow(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await sweepStuckWork();
    if (result.expiredQuestions || result.failedUploads) log("warn", "maintenance.sweep", result);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    log("error", "maintenance.sweep_failed", { error });
    return Response.json({ ok: false }, { status: 503 });
  }
}
