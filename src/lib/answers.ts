import type { Topic } from "./mock-store";

export const UNKNOWN_ANSWER = "I'm sorry, I don't have that information right now.";

type Rule = { pattern: RegExp; topic: Topic; answer: string | null };

// Order matters: first match wins. Fictional demo answers only.
const RULES: Rule[] = [
  { pattern: /price|cost|rate|how much|cheap|afford|\$|fee\b/i, topic: "Prices", answer: "Our fictional rates start at $120 a night for a Standard room, $165 for a Deluxe and $240 for a Sea-View Suite. Breakfast is $14 per guest if not included." },
  { pattern: /check[ -]?(in|out)|arriv|late arrival/i, topic: "Check-in/out", answer: "Check-in at our fictional Seaview Hotel starts at 3 pm. Check-out is at 11 am. Welcome!" },
  { pattern: /breakfast/i, topic: "Restaurant", answer: "Breakfast is served in the Seaview dining room from 7 am to 10 am daily. These are sample hours for this demo." },
  { pattern: /park|garage|valet/i, topic: "Parking", answer: "Our fictional hotel offers complimentary guest parking beside the main entrance. No reservation needed." },
  { pattern: /pool|swim|towel/i, topic: "Pool & Spa", answer: "The pool is open from 7 am to 9 pm daily, with towels available poolside. These are sample details for this demo." },
  { pattern: /room|suite|bed\b|beds\b|family|sea[ -]?view|view/i, topic: "Rooms", answer: "We have Standard, Deluxe and Sea-View Suite rooms, plus family rooms that sleep four. All are sample rooms for this demo." },
  // Recognised topics we have no answer for.
  { pattern: /spa|massage|sauna|gym/i, topic: "Pool & Spa", answer: null },
  { pattern: /dinner|lunch|restaurant|menu|vegan|vegetarian|bar\b|food/i, topic: "Restaurant", answer: null },
  { pattern: /\bev\b|charger|charging/i, topic: "Parking", answer: null },
];

export function classifyQuestion(text: string): { topic: Topic; answer: string | null } {
  const rule = RULES.find(({ pattern }) => pattern.test(text));
  return rule ? { topic: rule.topic, answer: rule.answer } : { topic: "Other", answer: null };
}
