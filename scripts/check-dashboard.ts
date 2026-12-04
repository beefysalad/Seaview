import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import type { DashboardSnapshot } from "../src/lib/stats";
config({ path: ".env.local", quiet: true }); config({ path: ".env", quiet: true });

async function main() {
  const { db } = await import("../src/lib/db");
  const { dashboardSnapshot } = await import("../src/lib/admin/stats");
  const before = await dashboardSnapshot();
  const sessionIds = [randomUUID(), randomUUID()];
  const today = before.days.at(-1)!.date;
  const boundary = new Date(`${today}T00:00:00+08:00`).getTime();
  const previousDay = new Date(boundary - 60_000);
  const currentDay = new Date(boundary + 60_000);
  const controllers: AbortController[] = [];
  type Feed = { reader: ReadableStreamDefaultReader<Uint8Array>; buffer: string; decoder: TextDecoder };
  const snapshotFrom = async (feed: Feed, predicate: (snapshot: DashboardSnapshot) => boolean): Promise<DashboardSnapshot> => {
    while (true) {
      let split: number;
      while ((split = feed.buffer.indexOf("\n\n")) >= 0) {
        const event = feed.buffer.slice(0, split); feed.buffer = feed.buffer.slice(split + 2);
        if (event.startsWith("event: snapshot\n")) {
          const snapshot = JSON.parse(event.slice(event.indexOf("data: ") + 6));
          if (predicate(snapshot)) return snapshot;
        }
      }
      const { done, value } = await feed.reader.read();
      assert.equal(done, false, "Stream closed before expected update");
      feed.buffer += feed.decoder.decode(value, { stream: true });
    }
  };
  const feeds: Feed[] = [];
  try {
    if (process.argv.includes("--live")) {
      for (let i = 0; i < 2; i++) {
        const controller = new AbortController(); controllers.push(controller);
        const response = await fetch(`${process.env.TEST_APP_URL ?? "http://localhost:3000"}/api/admin/stats/stream`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]) });
        assert.equal(response.status, 200); assert.match(response.headers.get("content-type")!, /text\/event-stream/);
        const feed = { reader: response.body!.getReader(), buffer: "", decoder: new TextDecoder() };
        feeds.push(feed); await snapshotFrom(feed, () => true);
      }
    }
    const ids = await db.$transaction(async (tx) => {
      await tx.chatSession.create({ data: { id: sessionIds[0], createdAt: previousDay } });
      await tx.chatSession.create({ data: { id: sessionIds[1], createdAt: currentDay } });
      const rows = [];
      for (const [index, status] of (["ANSWERED", "UNANSWERED", "FAILED", "PENDING"] as const).entries()) {
        rows.push(await tx.question.create({ data: { sessionId: sessionIds[index < 2 ? 0 : 1], requestId: randomUUID(), text: `Dashboard test ${status}`, status, topic: index < 2 ? "RESTAURANT" : "OTHER", createdAt: index === 0 ? previousDay : currentDay } }));
      }
      await tx.contactRequest.create({ data: { questionId: rows[1].id, name: "Dashboard Test Guest", phone: "+15555550100", email: "guest@example.test", createdAt: currentDay } });
      return rows.map((row) => row.id);
    });
    const after = await dashboardSnapshot();
    for (const [key, increment] of Object.entries({ sessions: 2, questions: 4, answered: 1, unanswered: 1, failed: 1, pending: 1, contacts: 1 })) {
      const field = key as keyof DashboardSnapshot["totals"];
      assert.equal(after.totals[field] - before.totals[field], increment, key);
    }
    assert.equal(after.days.length, 7);
    assert.equal(after.timeZone, "Asia/Manila");
    assert.equal(after.days[5].answered - before.days[5].answered, 1);
    assert.equal(after.days[5].sessions - before.days[5].sessions, 1);
    assert.equal(after.days[6].questions - before.days[6].questions, 3);
    assert.equal(after.days[6].unanswered - before.days[6].unanswered, 1);
    assert.equal(after.days[6].contacts - before.days[6].contacts, 1);
    const topicCount = (state: DashboardSnapshot, name: string) => state.topics.find((row) => row.topic === name)!.count;
    assert.equal(topicCount(after, "Restaurant") - topicCount(before, "Restaurant"), 2);
    assert.equal(after.topics.reduce((sum, row) => sum + row.count, 0), after.totals.questions);
    const row = after.unanswered.find((item) => item.id === ids[1]);
    assert.equal(row?.contact?.name, "Dashboard Test Guest");
    assert.equal(after.unanswered.some((item) => item.id === ids[2]), false, "Failures are not unanswered questions");
    if (feeds.length) {
      const updates = await Promise.all(feeds.map((feed) => snapshotFrom(feed, (s) => s.totals.questions === after.totals.questions)));
      assert.equal(updates[0].totals.contacts, after.totals.contacts);
      assert.equal(updates[1].totals.contacts, after.totals.contacts);
      const rest = await fetch(`${process.env.TEST_APP_URL ?? "http://localhost:3000"}/api/admin/stats`).then((r) => r.json());
      assert.deepEqual(rest.totals, after.totals);
      console.log("PASS: two independent live event streams and REST receive committed changes.");
    }
    console.log("PASS: real counts, topic aggregation, Manila midnight boundaries, seven-day buckets, contact joins, and failed/pending separation.");
  } finally {
    controllers.forEach((controller) => controller.abort());
    await db.chatSession.deleteMany({ where: { id: { in: sessionIds } } });
    await db.$disconnect();
    console.log("Dashboard test data removed.");
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
