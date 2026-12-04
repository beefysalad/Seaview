import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { timed } from "@/lib/observability/log";
import { ANSWER_PROMPT, PROMPT_VERSION, VERIFY_PROMPT } from "./prompts";
import { ChatError, draftSchema, type Draft, type Retrieval } from "./contracts";

export type Generate = (question: string, context: Retrieval) => Promise<Draft>;
export type Verify = (question: string, context: Retrieval, draft: Draft) => Promise<boolean>;
const model = () => process.env.CHAT_MODEL || "gpt-4.1-mini";
const client = () => {
  if (!process.env.OPENAI_API_KEY) throw new ChatError("The assistant is not configured yet. Please try again later.");
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 35_000, maxRetries: 0 });
};

// The model chooses passage IDs; only the server copies PDF text into citations.
// This avoids false unknown answers caused by stitched or paraphrased quotations.
export function sourceCitations(ids: string[], context: Retrieval): Draft["citations"] {
  return [...new Set(ids)].map((id) => {
    const chunk = context.chunks.find((item) => item.id === id);
    if (!chunk) throw new ChatError("The assistant selected an unknown source. Please retry.");
    return { chunkId: id, quote: chunk.content.trim() };
  });
}

export const generateAnswer: Generate = async (question, context) => {
  if (!context.chunks.length) throw new ChatError("No passages are available to generate an answer.");
  const passageIds = context.chunks.map((chunk) => chunk.id) as [string, ...string[]];
  const outputSchema = draftSchema.omit({ citations: true }).extend({ citationIds: z.array(z.enum(passageIds)) });
  const response = await timed("llm.answer", { model: model(), promptVersion: PROMPT_VERSION }, () => client().responses.parse({
    model: model(), store: false, max_output_tokens: 1600,
    instructions: ANSWER_PROMPT,
    input: JSON.stringify({ currentQuestion: question, conversation: context.history, pdfPassages: context.chunks }),
    text: { format: zodTextFormat(outputSchema, "hotel_answer") },
  }), (r) => ({ status: r.status, tokens: r.usage?.total_tokens }));
  if (response.status !== "completed" || !response.output_parsed) throw new ChatError("The assistant could not finish its answer. Please retry.");
  const { citationIds, ...draft } = response.output_parsed;
  return { ...draft, citations: sourceCitations(citationIds, context) };
};

export const verifyAnswer: Verify = async (question, context, draft) => {
  const response = await timed("llm.verify", { model: model(), promptVersion: PROMPT_VERSION }, () => client().responses.parse({
    model: model(), store: false, max_output_tokens: 300,
    instructions: VERIFY_PROMPT,
    input: JSON.stringify({ question, conversation: context.history, candidate: draft.answer, citedEvidence: draft.citations }),
    text: { format: zodTextFormat(z.object({ supported: z.boolean() }), "evidence_check") },
  }), (r) => ({ status: r.status, tokens: r.usage?.total_tokens }));
  if (response.status !== "completed" || !response.output_parsed) throw new ChatError("The assistant could not verify its answer. Please retry.");
  return response.output_parsed.supported;
};
