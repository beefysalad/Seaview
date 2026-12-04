import { ChatError } from "@/lib/chat/contracts";

const NETWORK_CODES = new Set(["ECONNRESET", "ECONNREFUSED", "ECONNABORTED", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "EPIPE", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "UND_ERR_HEADERS_TIMEOUT"]);
const NETWORK_NAMES = new Set(["APIConnectionError", "APIConnectionTimeoutError", "TimeoutError", "AbortError", "FetchError"]);

// True for failures a retry can plausibly fix: upstream (OpenAI) 408/409/429/5xx and network/timeouts.
// Our own typed errors (ChatError, IngestionError) are decisions, not outages, unless they carry an explicit `transient` flag.
export function isTransientError(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== "object" || depth > 3) return false;
  const e = error as { transient?: unknown; status?: unknown; code?: unknown; name?: unknown; cause?: unknown };
  if (typeof e.transient === "boolean") return e.transient;
  if (error instanceof ChatError) return false;
  if (typeof e.status === "number") return e.status === 408 || e.status === 409 || e.status === 429 || e.status >= 500;
  if (typeof e.code === "string" && NETWORK_CODES.has(e.code)) return true;
  if (typeof e.name === "string" && NETWORK_NAMES.has(e.name)) return true;
  return isTransientError(e.cause, depth + 1);
}
