import { z } from "zod";
import { db } from "@/lib/db";
import { ChatError, chatInput } from "@/lib/chat/contracts";
import { beginQuestion, conversationHistory, expireQuestions, failQuestion, replyFor } from "@/lib/chat/service";
import { errorResponse, readJson } from "@/lib/chat/http";

export const maxDuration = 240;
const DISPATCH_TIMEOUT_MS = 10_000;

export async function GET(request: Request) {
  try {
    const sessionId = z.uuid().safeParse(request.headers.get("x-chat-session"));
    if (!sessionId.success) throw new ChatError("Start a conversation first.", 400);
    const requestId = new URL(request.url).searchParams.get("requestId");
    if (!requestId) return Response.json(await conversationHistory(sessionId.data), { headers: { "Cache-Control": "no-store" } });
    if (!z.uuid().safeParse(requestId).success) throw new ChatError("Invalid request ID.", 400);
    await expireQuestions(sessionId.data);
    const question = await db.question.findUnique({ where: { requestId } });
    if (!question || question.sessionId !== sessionId.data) throw new ChatError("Question not found.", 404);
    return Response.json(replyFor(question), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const parsed = chatInput.safeParse(await readJson(request));
    if (!parsed.success) throw new ChatError("Provide a session ID, request ID, and a message between 1 and 2,000 characters.", 400);
    const url = process.env.N8N_CHAT_WEBHOOK_URL;
    const secret = process.env.CHAT_WORKFLOW_SECRET;
    if (!url || !secret) throw new ChatError("The assistant is not configured yet. Please try again later.");
    const { question, dispatch } = await beginQuestion(parsed.data);
    if (dispatch) {
      try {
        // Dispatch only: n8n acknowledges on receipt and the browser polls the database for the result.
        const response = await fetch(url, {
          method: "POST", headers: { "Content-Type": "application/json", "X-Chat-Secret": secret },
          body: JSON.stringify({ questionId: question.id, attempt: question.attempt }), signal: AbortSignal.timeout(DISPATCH_TIMEOUT_MS),
        });
        await response.body?.cancel().catch(() => {});
        if (!response.ok) throw new Error("Workflow unavailable");
      } catch {
        await failQuestion(question.id, question.attempt, "The assistant could not finish its response. Please retry your question.");
      }
    }
    const saved = await db.question.findUniqueOrThrow({ where: { id: question.id } });
    return Response.json(replyFor(saved), { status: saved.status === "PENDING" ? 202 : saved.status === "FAILED" ? 503 : 200 });
  } catch (error) { return errorResponse(error); }
}
