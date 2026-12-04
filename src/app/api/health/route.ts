import { db } from "@/lib/db";
import { PROMPT_VERSION } from "@/lib/chat/prompts";

// Liveness/readiness probe for container orchestrators (Azure App Service health check, AKS, Compose).
export async function GET() {
  const checks = { database: false, pgvector: false, openaiConfigured: !!process.env.OPENAI_API_KEY, workflowsConfigured: !!process.env.N8N_CHAT_WEBHOOK_URL && !!process.env.N8N_INGEST_WEBHOOK_URL };
  try {
    const [row] = await db.$queryRaw<{ vector: boolean }[]>`SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS vector`;
    checks.database = true;
    checks.pgvector = !!row?.vector;
  } catch { /* reported through the checks object */ }
  const ok = checks.database && checks.pgvector;
  return Response.json({ status: ok ? "ok" : "degraded", promptVersion: PROMPT_VERSION, checks }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
