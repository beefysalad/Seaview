import { beforeEach, describe, expect, it, vi } from "vitest";

const chat = vi.hoisted(() => ({ retrieveQuestion: vi.fn(), draftQuestion: vi.fn(), finishQuestion: vi.fn(), failQuestion: vi.fn() }));
const kb = vi.hoisted(() => ({ activateVersion: vi.fn(), embedVersion: vi.fn(), extractVersion: vi.fn(), failUpload: vi.fn() }));
vi.mock("@/lib/chat/service", () => chat);
vi.mock("@/lib/knowledge/service", () => kb);
vi.spyOn(console, "error").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});

import { POST as chatStage } from "@/app/api/internal/chat/[stage]/route";
import { POST as ingestStage } from "@/app/api/internal/ingestion/[stage]/route";

const qid = "5f0b7c55-5a7a-4f55-9a5e-6c1b6c0b6c11";
const call = (handler: typeof chatStage, stage: string, body: object, header: [string, string]) =>
  handler(new Request("http://x/api", { method: "POST", headers: { [header[0]]: header[1], "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ stage }) });
const chatCall = (stage: string) => call(chatStage, stage, { questionId: qid, attempt: 1 }, ["x-chat-secret", "s"]);
const ingestCall = (stage: string) => call(ingestStage, stage, { versionId: qid }, ["x-ingestion-secret", "i"]);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CHAT_WORKFLOW_SECRET = "s";
  process.env.INGESTION_SECRET = "i";
});

describe("chat stage route", () => {
  it("returns 503 transient without failing the question on upstream outages", async () => {
    chat.draftQuestion.mockRejectedValue({ status: 429 });
    const res = await chatCall("answer");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, transient: true, stage: "answer" });
    expect(chat.failQuestion).not.toHaveBeenCalled();
  });
  it("fails the question and returns 200 on permanent errors", async () => {
    chat.retrieveQuestion.mockRejectedValue(new Error("bad data"));
    const res = await chatCall("retrieve");
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(false);
    expect(chat.failQuestion).toHaveBeenCalledOnce();
  });
  it("fail stage marks the question failed", async () => {
    const res = await chatCall("fail");
    expect(await res.json()).toEqual({ ok: true, stage: "fail" });
    expect(chat.failQuestion).toHaveBeenCalledWith(qid, 1, "The assistant could not finish its response. Please retry your question.");
  });
  it("rejects bad secrets", async () => {
    const res = await call(chatStage, "verify", { questionId: qid, attempt: 1 }, ["x-chat-secret", "nope"]);
    expect(res.status).toBe(401);
  });
});

describe("ingestion stage route", () => {
  it("embed returns the remaining chunk count", async () => {
    kb.embedVersion.mockResolvedValue({ remaining: 12 });
    expect(await (await ingestCall("embed")).json()).toEqual({ ok: true, versionId: qid, stage: "embed", remaining: 12 });
  });
  it("returns 503 transient without failing the upload", async () => {
    kb.embedVersion.mockRejectedValue({ status: 503 });
    const res = await ingestCall("embed");
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ ok: false, transient: true });
    expect(kb.failUpload).not.toHaveBeenCalled();
  });
  it("fails the upload on permanent errors and via the fail stage", async () => {
    kb.activateVersion.mockRejectedValue(new Error("incomplete"));
    const res = await ingestCall("activate");
    expect(res.status).toBe(200);
    expect(kb.failUpload).toHaveBeenCalledOnce();
    kb.failUpload.mockClear();
    expect(await (await ingestCall("fail")).json()).toEqual({ ok: true, stage: "fail" });
    expect(kb.failUpload).toHaveBeenCalledWith(qid, "PDF processing failed. Upload the file again.");
  });
});
