import { afterEach, describe, expect, it, vi } from "vitest";
import { log, redact, timed } from "@/lib/observability/log";

afterEach(() => vi.restoreAllMocks());

describe("redact", () => {
  it("removes emails and phone numbers", () => {
    expect(redact("Call +1 (513) 555-0142 or mail jane.doe@example.com")).toBe("Call [phone] or mail [email]");
  });
  it("leaves ordinary text and short numbers alone", () => {
    expect(redact("Check-in at 3:00 pm, room 204")).toBe("Check-in at 3:00 pm, room 204");
  });
});

describe("log", () => {
  it("writes one JSON line, redacts secrets and PII, and serialises errors", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    log("error", "test.event", { apiKey: "sk-secret", note: "email bob@example.com", error: new Error("fail for bob@example.com") });
    const line = JSON.parse(spy.mock.calls[0][0] as string);
    expect(line).toMatchObject({ level: "error", event: "test.event", apiKey: "[redacted]", note: "email [email]", error: { name: "Error", message: "fail for [email]" } });
    expect(typeof line.ts).toBe("string");
  });
});

describe("timed", () => {
  it("logs latency on success and returns the result", async () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    await expect(timed("op", { a: 1 }, async () => 42, (r) => ({ r }))).resolves.toBe(42);
    expect(JSON.parse(spy.mock.calls[0][0] as string)).toMatchObject({ event: "op", ok: true, r: 42, a: 1 });
  });
  it("logs and rethrows failures", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(timed("op", {}, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(JSON.parse(spy.mock.calls[0][0] as string)).toMatchObject({ ok: false });
  });
});
