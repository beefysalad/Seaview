import { z } from "zod";
import { ChatError } from "@/lib/chat/contracts";
import { isTransientError } from "@/lib/observability/transient";
import { log } from "@/lib/observability/log";
import { trustedWorkflow } from "@/lib/chat/http";
import { draftQuestion, failQuestion, finishQuestion, retrieveQuestion } from "@/lib/chat/service";

export const maxDuration = 240;
const input = z.object({ questionId: z.uuid(), attempt: z.number().int().positive() }).strict();

export async function POST(request: Request, context: { params: Promise<{ stage: string }> }) {
  if (!trustedWorkflow(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { stage } = await context.params;
  if (!["retrieve", "answer", "verify", "fail"].includes(stage)) return Response.json({ error: "Unknown stage" }, { status: 404 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid workflow input" }, { status: 400 });
  const { questionId, attempt } = parsed.data;
  if (stage === "fail") {
    await failQuestion(questionId, attempt, "The assistant could not finish its response. Please retry your question.");
    return Response.json({ ok: true, stage });
  }
  try {
    if (stage === "retrieve") await retrieveQuestion(questionId, attempt);
    if (stage === "answer") await draftQuestion(questionId, attempt);
    if (stage === "verify") await finishQuestion(questionId, attempt);
    return Response.json({ ok: true, questionId, attempt, stage });
  } catch (error) {
    const diagnostic = error as { name?: string; code?: string; status?: number };
    log("error", "chat.stage_failed", { questionId, stage, name: diagnostic?.name, code: diagnostic?.code, status: diagnostic?.status, transient: isTransientError(error) });
    // Upstream outages are retryable by n8n: the stages are idempotent and guarded by attempt/PENDING checks.
    if (isTransientError(error)) return Response.json({ ok: false, transient: true, stage }, { status: 503 });
    const message = error instanceof ChatError ? error.message : "The assistant is temporarily unavailable. Please retry your question.";
    await failQuestion(questionId, attempt, message);
    return Response.json({ ok: false, questionId, attempt, stage });
  }
}
