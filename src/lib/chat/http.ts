import { createHash, timingSafeEqual } from "node:crypto";
import { ChatError } from "./contracts";

export function trustedWorkflow(request: Request) {
  const expected = process.env.CHAT_WORKFLOW_SECRET;
  const actual = request.headers.get("x-chat-secret");
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return !!expected && !!actual && timingSafeEqual(hash(expected), hash(actual));
}

export async function readJson(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new ChatError("Use the chat on this site to send a request.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ChatError("Send a JSON request.", 400);
  const reader = request.body?.getReader();
  if (!reader) throw new ChatError("The request is empty.", 400);
  const parts: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 16_384) { await reader.cancel(); throw new ChatError("The request is too large.", 413); }
    parts.push(value);
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); }
  catch { throw new ChatError("Send valid JSON.", 400); }
}

export function errorResponse(error: unknown) {
  return Response.json({ error: error instanceof ChatError ? error.message : "The assistant is temporarily unavailable. Please retry." }, { status: error instanceof ChatError ? error.status : 503 });
}
