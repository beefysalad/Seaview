import { z } from "zod";
import { db } from "@/lib/db";
import { ChatError } from "@/lib/chat/contracts";
import { errorResponse, readJson } from "@/lib/chat/http";

const input = z.object({
  sessionId: z.uuid(), questionId: z.uuid(), name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).regex(/^[+()\d\s.-]+$/).refine((s) => s.replace(/\D/g, "").length >= 7),
  email: z.email().trim().max(254),
}).strict();

export async function POST(request: Request) {
  try {
    const parsed = input.safeParse(await readJson(request));
    if (!parsed.success) throw new ChatError("Enter a valid name, phone number, and email address.", 400);
    const { sessionId, questionId, ...fields } = parsed.data;
    const question = await db.question.findFirst({ where: { id: questionId, sessionId, status: "UNANSWERED" }, select: { id: true } });
    if (!question) throw new ChatError("This unanswered question was not found in your conversation.", 404);
    const contact = await db.contactRequest.upsert({ where: { questionId }, create: { questionId, ...fields }, update: {}, select: { id: true } });
    return Response.json({ id: contact.id, saved: true, emailDeliveryEnabled: false });
  } catch (error) { return errorResponse(error); }
}
