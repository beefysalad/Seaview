import { describe, expect, it } from "vitest";
import { isTransientError } from "@/lib/observability/transient";
import { ChatError } from "@/lib/chat/contracts";
import { IngestionError } from "@/lib/knowledge/pdf";

describe("isTransientError", () => {
  it("treats upstream status codes 408/409/429/5xx as transient", () => {
    for (const status of [408, 409, 429, 500, 502, 503]) expect(isTransientError({ status })).toBe(true);
  });
  it("treats 4xx client errors as permanent", () => {
    for (const status of [400, 401, 403, 404, 422]) expect(isTransientError({ status })).toBe(false);
  });
  it("recognises network and timeout errors, including nested causes", () => {
    expect(isTransientError({ code: "ECONNRESET" })).toBe(true);
    expect(isTransientError({ name: "APIConnectionTimeoutError" })).toBe(true);
    expect(isTransientError(new DOMException("t", "TimeoutError"))).toBe(true);
    expect(isTransientError(new TypeError("fetch failed", { cause: { code: "ETIMEDOUT" } }))).toBe(true);
  });
  it("does not retry our own typed errors or unknown values", () => {
    expect(isTransientError(new ChatError("not configured"))).toBe(false);
    expect(isTransientError(new IngestionError("bad pdf", 503))).toBe(false);
    expect(isTransientError(new IngestionError("down", 502, true))).toBe(true);
    expect(isTransientError(new Error("boom"))).toBe(false);
    expect(isTransientError(null)).toBe(false);
  });
});
