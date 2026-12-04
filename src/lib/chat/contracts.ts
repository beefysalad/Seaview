import { z } from "zod";

export const UNKNOWN_ANSWER = "I'm sorry, I don't have that information right now.";
export const CHAT_TIMEOUT_MS = 180_000;
export const TOPICS = ["ROOMS", "RESTAURANT", "POOL_SPA", "PARKING", "CHECK_IN_OUT", "PRICES", "OTHER"] as const;
export const chatInput = z.object({ sessionId: z.uuid(), requestId: z.uuid(), message: z.string().trim().min(1).max(2000) }).strict();
export const draftSchema = z.object({
  answerable: z.boolean(),
  answer: z.string(),
  topic: z.enum(TOPICS),
  citations: z.array(z.object({ chunkId: z.string(), quote: z.string() })),
});
export const candidateSchema = z.object({ id: z.string(), pageNumber: z.number(), content: z.string() });
export const retrievalSchema = z.object({
  filename: z.string(),
  chunks: z.array(candidateSchema),
  history: z.array(z.object({ question: z.string(), answer: z.string().nullable() })),
});
export const sourceSchema = z.object({ chunkId: z.string(), pageNumber: z.number(), filename: z.string(), quote: z.string() });
export type Draft = z.infer<typeof draftSchema>;
export type Retrieval = z.infer<typeof retrievalSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type ChatInput = z.infer<typeof chatInput>;
export type ChatReply = {
  questionId: string;
  sessionId: string;
  requestId: string;
  status: "PENDING" | "ANSWERED" | "UNANSWERED" | "FAILED";
  answer: string | null;
  sources: Source[];
  offerContact: boolean;
  error: string | null;
};
export type ConversationMessage = { id: string; role: "user" | "assistant"; content: string; sources?: Source[]; contactForQuestionId?: string; contactSaved?: boolean };
export type HistoryReply = { messages: ConversationMessage[]; pending: { requestId: string; message: string; status: string } | null };

export class ChatError extends Error {
  constructor(message: string, public status = 503) { super(message); }
}

export function fallbackTopic(text: string): typeof TOPICS[number] {
  if (/price|cost|rate|how much|fee\b/i.test(text)) return "PRICES";
  if (/check[ -]?(in|out)|arrival/i.test(text)) return "CHECK_IN_OUT";
  if (/breakfast|restaurant|dinner|lunch|food|menu/i.test(text)) return "RESTAURANT";
  if (/pool|spa|swim|gym/i.test(text)) return "POOL_SPA";
  if (/park|garage|valet/i.test(text)) return "PARKING";
  if (/room|suite|bed/i.test(text)) return "ROOMS";
  return "OTHER";
}
