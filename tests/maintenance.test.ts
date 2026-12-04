import { afterEach, describe, expect, it, vi } from "vitest";
import { STUCK_UPLOAD_MS, sweepStuckWork } from "@/lib/maintenance";
import { CHAT_TIMEOUT_MS } from "@/lib/chat/contracts";
import { validVectors } from "@/lib/knowledge/service";
import { EMBEDDING_DIMENSIONS } from "@/lib/knowledge/embeddings";
import { workflowErrorInput } from "@/lib/workflow-error";

vi.mock("@/lib/db", () => ({ db: {} }));
afterEach(() => vi.restoreAllMocks());

describe("sweepStuckWork", () => {
  it("fails old PENDING questions and stuck PROCESSING uploads and reports counts", async () => {
    const now = Date.now();
    const q = vi.fn().mockResolvedValue({ count: 2 });
    const d = vi.fn().mockResolvedValue({ count: 1 });
    const result = await sweepStuckWork({ question: { updateMany: q }, documentVersion: { updateMany: d } }, now);
    expect(result).toEqual({ expiredQuestions: 2, failedUploads: 1 });
    const qa = q.mock.calls[0][0];
    expect(qa.where.status).toBe("PENDING");
    expect(qa.where.startedAt.lt.getTime()).toBe(now - CHAT_TIMEOUT_MS);
    expect(qa.data).toMatchObject({ status: "FAILED", error: "The response timed out. Please retry your question." });
    const da = d.mock.calls[0][0];
    expect(da.where.status).toBe("PROCESSING");
    expect(da.where.createdAt.lt.getTime()).toBe(now - STUCK_UPLOAD_MS);
    expect(da.data.status).toBe("FAILED");
  });
});

describe("validVectors", () => {
  const vec = () => Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.1);
  it("accepts a full batch and rejects wrong counts, sizes, NaN and zero vectors", () => {
    expect(validVectors([vec(), vec()], 2)).toBe(true);
    expect(validVectors([vec()], 2)).toBe(false);
    expect(validVectors([[1, 2]], 1)).toBe(false);
    expect(validVectors([vec().map(() => NaN)], 1)).toBe(false);
    expect(validVectors([vec().map(() => 0)], 1)).toBe(false);
  });
});

describe("workflowErrorInput", () => {
  it("truncates to 500 chars and rejects unknown fields", () => {
    expect(workflowErrorInput.parse({ workflow: "x".repeat(900) }).workflow).toHaveLength(500);
    expect(workflowErrorInput.safeParse({ workflow: "w", extra: 1 }).success).toBe(false);
    expect(workflowErrorInput.safeParse({}).success).toBe(false);
  });
});
