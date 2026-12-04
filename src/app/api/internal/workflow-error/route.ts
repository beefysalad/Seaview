import { trustedWorkflow } from "@/lib/chat/http";
import { log } from "@/lib/observability/log";
import { workflowErrorInput } from "@/lib/workflow-error";

export async function POST(request: Request) {
  if (!trustedWorkflow(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = workflowErrorInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid workflow error" }, { status: 400 });
  // Fields are bounded and redacted by log(); never include question text or secrets here.
  log("error", "workflow.failed", parsed.data);
  return Response.json({ ok: true });
}
