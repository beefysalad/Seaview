import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

async function pdf(text?: string) {
  const document = await PDFDocument.create();
  const page = document.addPage();
  if (text) page.drawText(text, { font: await document.embedFont(StandardFonts.Helvetica), size: 14, x: 40, y: 700 });
  return document.save();
}

async function main() {
  const { db } = await import("../src/lib/db");
  const { createUpload, extractVersion, embedVersion, activateVersion, failUpload } = await import("../src/lib/knowledge/service");
  const { chunkPages, extractChunks, validatePdf } = await import("../src/lib/knowledge/pdf");
  const ids: string[] = [];
  const original = await db.documentVersion.findFirst({ where: { active: true }, select: { id: true } });
  const pending = await db.documentVersion.count({ where: { status: "PROCESSING" } });
  assert.equal(pending, 0, "Wait for the current upload before running ingestion checks");
  const bytes = await pdf("TEST HOTEL GUIDE - fictional. Breakfast is served at 7 am.");
  const fakeEmbed = async (texts: string[]) => texts.map(() => Array.from({ length: 1536 }, (_, i) => i === 0 ? 1 : 0));
  const create = async (data = bytes) => {
    const version = await createUpload(data, "ingestion-check.pdf"); ids.push(version.id); return version;
  };
  try {
    assert.throws(() => validatePdf(new Uint8Array(), "empty.pdf"));
    assert.throws(() => validatePdf(bytes, "fake.txt"));
    assert.throws(() => validatePdf(new Uint8Array(10 * 1024 * 1024 + 1), "large.pdf"));
    await assert.rejects(extractChunks(await pdf()), /No readable text/);
    await assert.rejects(extractChunks(Buffer.from("%PDF-invalid")), /could not be read/);
    const chunks = chunkPages([{ num: 2, text: "A".repeat(2400) }, { num: 4, text: "Second page" }]);
    assert.equal(chunks.length, 4);
    assert.equal(chunks[0].pageNumber, 2);
    assert.equal(chunks[3].pageNumber, 4);
    assert.equal(chunks[0].content.slice(-200), chunks[1].content.slice(0, 200));

    const first = await create();
    await assert.rejects(createUpload(bytes, "concurrent.pdf"), /Another PDF/);
    await extractVersion(first.id);
    await assert.rejects(activateVersion(first.id), /incomplete/);
    await assert.rejects(embedVersion(first.id, async () => [[1]]), /invalid data/);
    await embedVersion(first.id, fakeEmbed);
    await extractVersion(first.id); // Retry preserves embeddings.
    await activateVersion(first.id);
    assert.equal((await db.documentVersion.findUniqueOrThrow({ where: { id: first.id } })).active, true);

    const failed = await create();
    await extractVersion(failed.id);
    await assert.rejects(embedVersion(failed.id, async () => { throw new Error("Simulated provider failure"); }));
    await failUpload(failed.id, "Simulated provider failure");
    await assert.rejects(activateVersion(failed.id), /expired/);
    assert.equal((await db.documentVersion.findFirstOrThrow({ where: { active: true } })).id, first.id);

    const second = await create();
    await extractVersion(second.id);
    await embedVersion(second.id, fakeEmbed);
    await activateVersion(second.id);
    await activateVersion(first.id); // A late retry must not switch back.
    assert.equal((await db.documentVersion.findFirstOrThrow({ where: { active: true } })).id, second.id);
    await failUpload(second.id, "Late network timeout");
    assert.equal((await db.documentVersion.findUniqueOrThrow({ where: { id: second.id } })).status, "READY");

    const stale = await create();
    await db.documentVersion.update({ where: { id: stale.id }, data: { createdAt: new Date(Date.now() - 240_000) } });
    await assert.rejects(extractVersion(stale.id), /timed out/);
    assert.equal((await db.documentVersion.findUniqueOrThrow({ where: { id: stale.id } })).status, "FAILED");
    console.log("PASS: PDF parsing, limits, page references, overlap, upload serialization, embedding validation, atomic replacement, failure preservation, retry safety, and timeout recovery (test embeddings).");

    if (process.argv.includes("--live")) {
      const base = process.env.TEST_APP_URL ?? "http://localhost:3000";
      const unauthorized = await fetch(`${base}/api/internal/ingestion/extract`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ versionId: second.id }) });
      assert.equal(unauthorized.status, 401);
      const upload = async (data: Uint8Array, expected: number) => {
        const form = new FormData(); form.append("file", new Blob([new Uint8Array(data)], { type: "application/pdf" }), "live-ingestion-check.pdf");
        const response = await fetch(`${base}/api/admin/knowledge`, { method: "POST", body: form, signal: AbortSignal.timeout(200_000) });
        const result = await response.json();
        if (result.latest?.filename === "live-ingestion-check.pdf" && !ids.includes(result.latest.id)) ids.push(result.latest.id);
        assert.equal(response.status, expected, JSON.stringify(result));
        return result;
      };
      const live = await upload(bytes, 201);
      assert.equal(live.active.status, "READY");
      assert.ok(live.active._count.chunks > 0);
      const failedLive = await upload(await pdf(), 422);
      assert.equal(failedLive.active.id, live.active.id);
      assert.match(failedLive.error, /No readable text/);
      const replacement = await upload(await pdf("TEST HOTEL GUIDE - updated fictional breakfast time: 8 am."), 201);
      assert.notEqual(replacement.active.id, live.active.id);
      console.log("PASS: live upload API → authenticated n8n workflow → real PDF parsing → OpenAI embeddings → activation; unreadable replacement preserves active PDF; valid replacement switches it.");
    }
  } finally {
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(731904)::text`;
      const active = await tx.documentVersion.findFirst({ where: { active: true } });
      const restore = !active || ids.includes(active.id);
      await tx.documentVersion.deleteMany({ where: { id: { in: ids } } });
      if (original && restore) await tx.documentVersion.update({ where: { id: original.id }, data: { active: true } });
    });
    await db.$disconnect();
    console.log("Test uploads removed; previous active document preserved.");
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
