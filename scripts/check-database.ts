import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

async function main() {
  const { db } = await import("../src/lib/db");
  const rollback = new Error("Rollback successful database check");
  const sessionId = randomUUID();
  try {
    await db.$transaction(async (tx) => {
      const extensions = await tx.$queryRaw<{ extname: string }[]>`SELECT extname FROM pg_extension WHERE extname = 'vector'`;
      assert.equal(extensions.length, 1, "pgvector must be installed");
      const version = await tx.documentVersion.create({ data: {
        filename: "database-check.pdf", storageKey: `checks/${randomUUID()}.pdf`, sizeBytes: 100,
        chunks: { create: { position: 0, pageNumber: 1, content: "Database verification fixture." } },
      }, include: { chunks: true } });
      assert.equal(version.status, "PROCESSING");
      assert.equal(version.chunks.length, 1);
      await tx.chatSession.create({ data: { id: sessionId, messages: { create: [
        { role: "USER", content: "Is there a shuttle?" },
        { role: "ASSISTANT", content: "I don't have that information." },
      ] } } });
      const requestId = randomUUID();
      const question = await tx.question.create({ data: {
        sessionId, requestId, text: "Is there a shuttle?", status: "UNANSWERED", versionId: version.id,
        contact: { create: { name: "Test Guest", phone: "+15555550100", email: "guest@example.test" } },
      }, include: { contact: true } });
      assert.equal(question.contact?.deliveryStatus, "PENDING");
      assert.equal(await tx.chatMessage.count({ where: { sessionId } }), 2);
      await tx.contactRequest.update({ where: { questionId: question.id }, data: { deliveryStatus: "SENT", deliveryAttempts: { increment: 1 }, sentAt: new Date() } });
      assert.equal((await tx.contactRequest.findUniqueOrThrow({ where: { questionId: question.id } })).deliveryAttempts, 1);

      // Savepoints allow testing rejected writes without aborting the outer check.
      await tx.$executeRawUnsafe('SAVEPOINT invalid_active');
      await assert.rejects(tx.documentVersion.update({ where: { id: version.id }, data: { active: true } }));
      await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT invalid_active');
      await tx.$executeRawUnsafe('SAVEPOINT duplicate_request');
      await assert.rejects(tx.question.create({ data: { sessionId, requestId, text: "Duplicate" } }));
      await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT duplicate_request');
      // Temporarily clear any active version; the entire transaction is rolled back.
      await tx.documentVersion.updateMany({ where: { active: true }, data: { active: null } });
      await tx.documentVersion.update({ where: { id: version.id }, data: { status: "READY", active: true } });
      await tx.$executeRawUnsafe('SAVEPOINT second_active');
      await assert.rejects(tx.documentVersion.create({ data: {
        filename: "second.pdf", storageKey: `checks/${randomUUID()}`, sizeBytes: 1, status: "READY", active: true,
      } }));
      await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT second_active');
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
    assert.equal(await db.chatSession.count({ where: { id: sessionId } }), 0);
    console.log("Database check passed: pgvector, related reads/writes, delivery updates, active-version and retry constraints. Test records rolled back.");
  } finally {
    await db.$disconnect();
  }
}

main().catch(() => {
  console.error("Database check failed. Verify DATABASE_URL, service availability, and applied migrations.");
  process.exitCode = 1;
});
