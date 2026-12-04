import { db } from "@/lib/db";
import { Prisma, type Question } from "@/generated/prisma/client";
import { embedTexts, EMBEDDING_DIMENSIONS, type Embed } from "@/lib/knowledge/embeddings";
import { CHAT_TIMEOUT_MS, ChatError, UNKNOWN_ANSWER, draftSchema, fallbackTopic, retrievalSchema, sourceSchema, type ChatInput, type ChatReply, type HistoryReply, type Draft, type Retrieval, type Source } from "./contracts";
import { log } from "@/lib/observability/log";
import { PROMPT_VERSION } from "./prompts";
import { generateAnswer, verifyAnswer, type Generate, type Verify } from "./model";

const deadline = () => new Date(Date.now() - CHAT_TIMEOUT_MS);
const pendingWhere = (id: string, attempt: number) => ({ id, attempt, status: "PENDING" as const, startedAt: { gte: deadline() } });

export async function expireQuestions(sessionId: string) {
  await db.question.updateMany({ where: { sessionId, status: "PENDING", startedAt: { lt: deadline() } }, data: { status: "FAILED", error: "The response timed out. Please retry your question." } });
}

export async function beginQuestion(input: ChatInput) {
  return db.$transaction(async (tx) => {
    // One in-flight question per session, across processes and browser tabs.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.sessionId}, 0))::text`;
    await tx.question.updateMany({ where: { sessionId: input.sessionId, status: "PENDING", startedAt: { lt: deadline() } }, data: { status: "FAILED", error: "The response timed out. Please retry your question." } });
    const existing = await tx.question.findUnique({ where: { requestId: input.requestId } });
    if (existing && (existing.sessionId !== input.sessionId || existing.text !== input.message)) throw new ChatError("This request ID belongs to a different question.", 409);
    if (existing && existing.status !== "FAILED") return { question: existing, dispatch: false };
    if (await tx.question.count({ where: { sessionId: input.sessionId, status: "PENDING" } })) throw new ChatError("Please wait for the current answer before sending another question.", 409);
    if (existing && existing.attempt >= 5) throw new ChatError("This question has reached its retry limit. Please send it again later.", 429);
    if (await tx.question.count({ where: { sessionId: input.sessionId, createdAt: { gte: new Date(Date.now() - 60_000) } } }) >= 20) throw new ChatError("Please wait a minute before sending more questions.", 429);
    const version = await tx.documentVersion.findFirst({ where: { active: true, status: "READY" }, select: { id: true } });
    if (existing) {
      const question = await tx.question.update({ where: { id: existing.id }, data: {
        status: "PENDING", attempt: { increment: 1 }, startedAt: new Date(), error: null,
        versionId: version?.id ?? null, retrieval: Prisma.DbNull, draft: Prisma.DbNull, evidence: [], answer: null, completedAt: null,
      } });
      return { question, dispatch: true };
    }
    await tx.chatSession.upsert({ where: { id: input.sessionId }, create: { id: input.sessionId }, update: {} });
    const question = await tx.question.create({ data: {
      sessionId: input.sessionId, requestId: input.requestId, text: input.message,
      versionId: version?.id, topic: fallbackTopic(input.message),
      messages: { create: { sessionId: input.sessionId, role: "USER", content: input.message } },
    } });
    return { question, dispatch: true };
  });
}

export async function failQuestion(id: string, attempt: number, error: string) {
  await db.question.updateMany({ where: { id, attempt, status: "PENDING" }, data: { status: "FAILED", error } });
}

async function currentQuestion(id: string, attempt: number) {
  const question = await db.question.findUniqueOrThrow({ where: { id } });
  if (question.attempt !== attempt || question.status !== "PENDING") return null;
  if (question.startedAt < deadline()) throw new ChatError("The response timed out. Please retry your question.");
  return question;
}

export function replyFor(question: Question): ChatReply {
  const parsed = sourceSchema.array().safeParse(question.evidence);
  return {
    questionId: question.id, sessionId: question.sessionId, requestId: question.requestId,
    status: question.status, answer: question.answer, sources: parsed.success ? parsed.data : [],
    offerContact: question.status === "UNANSWERED", error: question.error,
  };
}

export async function retrieveQuestion(id: string, attempt: number, embed: Embed = embedTexts) {
  const question = await currentQuestion(id, attempt);
  if (!question || question.retrieval !== null) return;
  const earlier = await db.question.findMany({
    where: { sessionId: question.sessionId, id: { not: id }, createdAt: { lt: question.createdAt }, status: { in: ["ANSWERED", "UNANSWERED"] } },
    orderBy: { createdAt: "desc" }, take: 4,
    select: { text: true, answer: true, versionId: true },
  });
  const history = earlier.reverse().map((item) => ({ question: item.text, answer: item.versionId === question.versionId ? item.answer : null }));
  const context: Retrieval = { filename: "", chunks: [], history };
  if (question.versionId) {
    const version = await db.documentVersion.findUniqueOrThrow({ where: { id: question.versionId }, select: { filename: true } });
    context.filename = version.filename;
    // Short recent questions supply the subject of pronouns without importing old
    // assistant claims into retrieval or treating history as a factual source.
    const query = [...history.slice(-2).map((h) => h.question.slice(0, 150)), question.text].join("\n");
    const [vector] = await embed([query]);
    if (!vector || vector.length !== EMBEDDING_DIMENSIONS || vector.some((n) => !Number.isFinite(n)) || !vector.some((n) => n !== 0)) throw new ChatError("The assistant could not search the document. Please retry.");
    const rows = await db.$queryRaw<{ id: string; pageNumber: number; content: string; similarity: number }[]>`
      SELECT id, page_number AS "pageNumber", content, 1 - (embedding <=> ${JSON.stringify(vector)}::vector) AS similarity
      FROM document_chunks WHERE version_id = ${question.versionId}::uuid AND embedding IS NOT NULL
      ORDER BY embedding <=> ${JSON.stringify(vector)}::vector LIMIT 8`;
    context.chunks = rows.filter((row) => row.similarity >= 0.2).map(({ id, pageNumber, content }) => ({ id, pageNumber, content }));
  }
  await db.question.updateMany({ where: { ...pendingWhere(id, attempt), retrieval: { equals: Prisma.DbNull } }, data: { retrieval: context } });
}

export async function draftQuestion(id: string, attempt: number, generate: Generate = generateAnswer) {
  const question = await currentQuestion(id, attempt);
  if (!question || question.draft !== null) return;
  const context = retrievalSchema.parse(question.retrieval);
  const draft = context.chunks.length
    ? draftSchema.parse(await generate(question.text, context))
    : { answerable: false, answer: "", topic: question.topic, citations: [] };
  await db.question.updateMany({ where: { ...pendingWhere(id, attempt), draft: { equals: Prisma.DbNull } }, data: { draft } });
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
export function validateCitations(draft: Draft, context: Retrieval): Source[] | null {
  if (!draft.answerable || !draft.answer.trim() || draft.answer.length > 2000 || !draft.citations.length || draft.citations.length > 8) return null;
  const sources: Source[] = [];
  for (const citation of draft.citations) {
    const chunk = context.chunks.find((item) => item.id === citation.chunkId);
    const quote = normalize(citation.quote);
    if (!chunk || quote.length < 12 || !normalize(chunk.content).includes(quote)) return null;
    sources.push({ chunkId: chunk.id, filename: context.filename, pageNumber: chunk.pageNumber, quote });
  }
  return sources;
}

export async function finishQuestion(id: string, attempt: number, verify: Verify = verifyAnswer) {
  const question = await currentQuestion(id, attempt);
  if (!question) return;
  const context = retrievalSchema.parse(question.retrieval);
  const draft = draftSchema.parse(question.draft);
  const sources = validateCitations(draft, context);
  const supported = !!sources && await verify(question.text, context, draft);
  const answer = supported ? draft.answer.trim() : UNKNOWN_ANSWER;
  // Outcome and reason only; question text is never logged. Feeds the groundedness/refusal rate.
  log("info", "chat.outcome", { questionId: id, attempt, promptVersion: PROMPT_VERSION, outcome: supported ? "answered" : "unanswered",
    reason: supported ? null : !draft.answerable ? "model_unanswerable" : !sources ? "citation_invalid" : "verifier_rejected",
    chunks: context.chunks.length, citations: draft.citations.length });
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM questions WHERE id = ${id}::uuid FOR UPDATE`;
    const current = await tx.question.findUniqueOrThrow({ where: { id } });
    if (current.attempt !== attempt || current.status !== "PENDING") return;
    if (current.startedAt < deadline()) throw new ChatError("The response timed out. Please retry your question.");
    await tx.question.update({ where: { id }, data: {
      answer, topic: draft.topic, status: supported ? "ANSWERED" : "UNANSWERED",
      evidence: supported ? sources! : [], error: null, completedAt: new Date(),
      messages: { create: { sessionId: current.sessionId, role: "ASSISTANT", content: answer } },
      // Only validated evidence is retained after completion.
      retrieval: Prisma.DbNull, draft: Prisma.DbNull,
    } });
  });
}

export async function conversationHistory(sessionId: string): Promise<HistoryReply> {
  await expireQuestions(sessionId);
  const [rows, unresolved] = await db.$transaction([
    db.chatMessage.findMany({ where: { sessionId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
      include: { question: { select: { status: true, evidence: true, contact: { select: { id: true } } } } } }),
    db.question.findFirst({ where: { sessionId }, orderBy: { createdAt: "desc" } }),
  ]);
  return {
    messages: rows.reverse().map((message) => ({
      id: message.id, role: message.role === "USER" ? "user" : "assistant", content: message.content,
      ...(message.role === "ASSISTANT" ? {
        sources: sourceSchema.array().safeParse(message.question?.evidence).data ?? [],
        contactForQuestionId: message.question?.status === "UNANSWERED" ? message.questionId! : undefined,
        contactSaved: !!message.question?.contact,
      } : {}),
    })),
    pending: unresolved && ["PENDING", "FAILED"].includes(unresolved.status) ? { requestId: unresolved.requestId, message: unresolved.text, status: unresolved.status } : null,
  };
}
