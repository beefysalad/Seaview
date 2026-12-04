export const TOPIC_LABELS = {
  ROOMS: "Rooms", RESTAURANT: "Restaurant", POOL_SPA: "Pool & Spa", PARKING: "Parking",
  CHECK_IN_OUT: "Check-in/out", PRICES: "Prices", OTHER: "Other",
} as const;
export type DayPoint = { label: string; date: string; answered: number; unanswered: number; questions: number; sessions: number; contacts: number };
export type UnansweredRow = {
  id: string; text: string; at: number;
  contact: { id: string; name: string; phone: string; email: string } | null;
};
export type DashboardSnapshot = {
  updatedAt: number;
  timeZone: string;
  totals: { sessions: number; questions: number; answered: number; unanswered: number; pending: number; failed: number; contacts: number };
  days: DayPoint[];
  topics: { topic: string; count: number }[];
  unanswered: UnansweredRow[];
};
