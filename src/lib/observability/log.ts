// Structured JSON logging. One line per event so Azure Monitor / any log shipper can parse it.
// Guest text and contact details are redacted before they reach logs (PHI-aware by default).
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE = /(?<!\d)\+?\d[\d\s().-]{6,}\d(?!\d)/g;
const SECRET_KEY = /^(authorization|cookie|api[-_]?key|secret|password|token|x-.*-secret)$/i;

export function redact(text: string): string {
  return text.replace(EMAIL, "[email]").replace(PHONE, "[phone]");
}

type Fields = Record<string, unknown>;

function sanitize(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return redact(value).slice(0, 500);
  if (value instanceof Error) return { name: value.name, message: redact(value.message) };
  if (Array.isArray(value)) return depth > 3 ? "[truncated]" : value.slice(0, 20).map((v) => sanitize(v, depth + 1));
  if (value && typeof value === "object") {
    if (depth > 3) return "[truncated]";
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SECRET_KEY.test(k) ? "[redacted]" : sanitize(v, depth + 1)]),
    );
  }
  return value;
}

export function log(level: "info" | "warn" | "error", event: string, fields: Fields = {}) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...(sanitize(fields) as Fields) });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

// Times an async call and logs latency plus outcome; rethrows the original error.
export async function timed<T>(event: string, fields: Fields, run: () => Promise<T>, extra?: (result: T) => Fields): Promise<T> {
  const started = performance.now();
  try {
    const result = await run();
    log("info", event, { ...fields, ms: Math.round(performance.now() - started), ok: true, ...extra?.(result) });
    return result;
  } catch (error) {
    log("error", event, { ...fields, ms: Math.round(performance.now() - started), ok: false, error });
    throw error;
  }
}
