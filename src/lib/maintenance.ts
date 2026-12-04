import { db } from "@/lib/db";
import { CHAT_TIMEOUT_MS } from "@/lib/chat/contracts";

export const STUCK_UPLOAD_MS = 15 * 60_000;

type Sweeper = {
  question: { updateMany(args: { where: object; data: object }): Promise<{ count: number }> };
  documentVersion: { updateMany(args: { where: object; data: object }): Promise<{ count: number }> };
};

// Global safety net for work the workflow abandoned (crashed execution, lost callback).
export async function sweepStuckWork(client: Sweeper = db as unknown as Sweeper, now = Date.now()) {
  const [questions, uploads] = await Promise.all([
    client.question.updateMany({ where: { status: "PENDING", startedAt: { lt: new Date(now - CHAT_TIMEOUT_MS) } }, data: { status: "FAILED", error: "The response timed out. Please retry your question." } }),
    client.documentVersion.updateMany({ where: { status: "PROCESSING", createdAt: { lt: new Date(now - STUCK_UPLOAD_MS) } }, data: { status: "FAILED", error: "Processing timed out. Please upload the PDF again." } }),
  ]);
  return { expiredQuestions: questions.count, failedUploads: uploads.count };
}
