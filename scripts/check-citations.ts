import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import type { Draft, Retrieval } from "../src/lib/chat/contracts";
config({ path: ".env.local", quiet: true }); config({ path: ".env", quiet: true });

async function main() {
  const { db } = await import("../src/lib/db");
  const { sourceCitations } = await import("../src/lib/chat/model");
  const { beginQuestion, draftQuestion, finishQuestion, validateCitations } = await import("../src/lib/chat/service");
  const sessions: string[] = [];
  const session = () => { const id = randomUUID(); sessions.push(id); return id; };
  const chunkId = randomUUID();
  const context: Retrieval = {
    filename: "Citation regression fixture", history: [],
    chunks: [{ id: chunkId, pageNumber: 1, content: "Check-in begins at 3:00 pm. Check-out is by 11:00 am. The front desk is staffed 24 hours a day." }],
  };
  const stitched: Draft = { answerable: true, answer: "Check-in begins at 3:00 pm. The front desk is staffed 24 hours a day.", topic: "CHECK_IN_OUT", citations: [{ chunkId, quote: "Check-in begins at 3:00 pm. The front desk is staffed 24 hours a day." }] };
  const grounded: Draft = { ...stitched, citations: sourceCitations([chunkId], context) };
  try {
    assert.equal(validateCitations(stitched, context), null, "Non-adjacent sentences must not pass as one exact quote");
    assert.equal(validateCitations(grounded, context)?.length, 1);
    assert.equal(grounded.citations[0].quote, context.chunks[0].content);
    assert.equal(sourceCitations([chunkId, chunkId], context).length, 1);
    assert.throws(() => sourceCitations([randomUUID()], context), /unknown source/);
    const accepted = await beginQuestion({ sessionId: session(), requestId: randomUUID(), message: "When can I check in and is the front desk open all day?" });
    await db.question.update({ where: { id: accepted.question.id }, data: { retrieval: context } });
    await draftQuestion(accepted.question.id, 1, async () => grounded);
    await finishQuestion(accepted.question.id, 1, async (_question, ctx, draft) => {
      assert.deepEqual(draft, grounded); assert.ok(validateCitations(draft, ctx)); return true;
    });
    assert.equal((await db.question.findUniqueOrThrow({ where: { id: accepted.question.id } })).status, "ANSWERED");

    const invalid = await beginQuestion({ sessionId: session(), requestId: randomUUID(), message: "When can I check in?" });
    await db.question.update({ where: { id: invalid.question.id }, data: { retrieval: context } });
    let invalidCalls = 0;
    await draftQuestion(invalid.question.id, 1, async () => { invalidCalls++; return stitched; });
    await finishQuestion(invalid.question.id, 1, async () => { throw new Error("Invalid citations must not reach verification"); });
    assert.equal(invalidCalls, 1);
    assert.equal((await db.question.findUniqueOrThrow({ where: { id: invalid.question.id } })).status, "UNANSWERED");
    console.log("PASS: source text is copied exactly from selected passages, duplicate IDs are deduplicated, unknown IDs and stitched quotes are rejected, and semantic verification still gates the answer.");

    if (process.argv.includes("--live")) {
      const active = await db.documentVersion.findFirstOrThrow({ where: { active: true }, select: { id: true, sourcePdf: true } });
      const expected = await readFile("test-data/seaview-hotel-test-guide.pdf");
      const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
      assert.ok(active.sourcePdf && hash(active.sourcePdf) === hash(expected), "Upload the generated Seaview test guide before running this live regression");
      const cases = [
        { question: "What time is check-in?", pattern: /3(?::00)?\s*p\.?m/i, page: 1 },
        { question: "What time is check-in?", pattern: /3(?::00)?\s*p\.?m/i, page: 1 },
        { question: "What time can I check in, and can I arrive after midnight?", pattern: /midnight/i, page: 1 },
        { question: "How much is a Deluxe Room?", pattern: /179/, page: 2 },
        { question: "What time does breakfast finish on Sunday?", pattern: /10:30/, page: 3 },
        { question: "Is there an airport shuttle?", pattern: /don't have that information/, page: null },
      ];
      for (const item of cases) {
        const response = await fetch(`${process.env.TEST_APP_URL ?? "http://localhost:3000"}/api/chat`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: session(), requestId: randomUUID(), message: item.question }), signal: AbortSignal.timeout(200_000),
        });
        const result = await response.json();
        assert.equal(response.status, 200, JSON.stringify(result));
        assert.equal(result.status, item.page ? "ANSWERED" : "UNANSWERED", JSON.stringify(result));
        assert.match(result.answer, item.pattern);
        if (item.page) assert.ok(result.sources.some((source: { pageNumber: number }) => source.pageNumber === item.page));
        else assert.equal(result.offerContact, true);
        console.log(`PASS live: ${item.question} -> ${result.answer}`);
      }
      assert.equal((await db.documentVersion.findFirstOrThrow({ where: { active: true } })).id, active.id);
    }
  } finally {
    await db.chatSession.deleteMany({ where: { id: { in: sessions } } });
    await db.$disconnect();
    console.log("Temporary test conversations removed. Active PDF and existing conversations unchanged.");
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
