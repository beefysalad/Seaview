import { db } from "@/lib/db";
import { TOPIC_LABELS, type DashboardSnapshot, type DayPoint } from "@/lib/stats";

export const REPORT_TIME_ZONE = "Asia/Manila";

export async function dashboardSnapshot(now = new Date()): Promise<DashboardSnapshot> {
  // Manila is UTC+8 without daylight saving; all trend buckets use that timezone.
  const today = new Date(now.getTime() + 8 * 60 * 60_000).toISOString().slice(0, 10);
  const days: DayPoint[] = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    return { date: date.toISOString().slice(0, 10), label: date.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }), answered: 0, unanswered: 0, questions: 0, sessions: 0, contacts: 0 };
  });
  const start = new Date(`${days[0].date}T00:00:00+08:00`);
  const end = new Date(`${today}T00:00:00+08:00`); end.setUTCDate(end.getUTCDate() + 1);
  return db.$transaction(async (tx) => {
    const [sessions, contacts, statuses, topics, unanswered, daily] = await Promise.all([
      tx.chatSession.count(),
      tx.contactRequest.count(),
      tx.question.groupBy({ by: ["status"], _count: { _all: true } }),
      tx.question.groupBy({ by: ["topic"], _count: { _all: true } }),
      tx.question.findMany({ where: { status: "UNANSWERED" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
        select: { id: true, text: true, createdAt: true, contact: { select: { id: true, name: true, phone: true, email: true } } } }),
      tx.$queryRaw<{ day: string; sessions: bigint; contacts: bigint; questions: bigint; answered: bigint; unanswered: bigint }[]>`
        SELECT day, sum(sessions)::bigint AS sessions, sum(contacts)::bigint AS contacts,
          sum(questions)::bigint AS questions, sum(answered)::bigint AS answered, sum(unanswered)::bigint AS unanswered
        FROM (
          SELECT to_char(created_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
            count(*) AS sessions, 0 AS contacts, 0 AS questions, 0 AS answered, 0 AS unanswered
          FROM chat_sessions WHERE created_at >= ${start} AND created_at < ${end} GROUP BY day
          UNION ALL
          SELECT to_char(created_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
            0, count(*), 0, 0, 0
          FROM contact_requests WHERE created_at >= ${start} AND created_at < ${end} GROUP BY day
          UNION ALL
          SELECT to_char(created_at AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
            0, 0, count(*), count(*) FILTER (WHERE status = 'ANSWERED'), count(*) FILTER (WHERE status = 'UNANSWERED')
          FROM questions WHERE created_at >= ${start} AND created_at < ${end} GROUP BY day
        ) AS counts GROUP BY day`,
    ]);
    const count = (status: string) => statuses.find((s) => s.status === status)?._count._all ?? 0;
    return {
      updatedAt: now.getTime(), timeZone: REPORT_TIME_ZONE,
      totals: { sessions, contacts, questions: statuses.reduce((sum, item) => sum + item._count._all, 0), answered: count("ANSWERED"), unanswered: count("UNANSWERED"), pending: count("PENDING"), failed: count("FAILED") },
      topics: Object.entries(TOPIC_LABELS).map(([key, topic]) => ({ topic, count: topics.find((item) => item.topic === key)?._count._all ?? 0 })),
      days: days.map((day) => {
        const row = daily.find((item) => item.day === day.date);
        return row ? { ...day, sessions: Number(row.sessions), contacts: Number(row.contacts), questions: Number(row.questions), answered: Number(row.answered), unanswered: Number(row.unanswered) } : day;
      }),
      unanswered: unanswered.map(({ createdAt, ...row }) => ({ ...row, at: createdAt.getTime() })),
    };
  }, { isolationLevel: "RepeatableRead", timeout: 10_000 });
}
