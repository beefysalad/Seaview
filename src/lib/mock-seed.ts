import type { MockState, Topic } from "./mock-store";

type Template = { text: string; topic: Topic };

const ANSWERED: Template[] = [
  { text: "What time is check-in?", topic: "Check-in/out" },
  { text: "What time is check-out?", topic: "Check-in/out" },
  { text: "Can I check in early?", topic: "Check-in/out" },
  { text: "What are the breakfast hours?", topic: "Restaurant" },
  { text: "Is breakfast included in my stay?", topic: "Restaurant" },
  { text: "Is parking available?", topic: "Parking" },
  { text: "Is parking free for guests?", topic: "Parking" },
  { text: "What are the pool hours?", topic: "Pool & Spa" },
  { text: "Are towels provided at the pool?", topic: "Pool & Spa" },
  { text: "Do you have family rooms?", topic: "Rooms" },
  { text: "What is the difference between Deluxe and Suite?", topic: "Rooms" },
  { text: "Do any rooms have a sea view?", topic: "Rooms" },
  { text: "How much is a Deluxe room per night?", topic: "Prices" },
  { text: "What is the price of a sea-view suite?", topic: "Prices" },
];

const UNANSWERED: Template[] = [
  { text: "Do you allow pets?", topic: "Other" },
  { text: "Can you arrange an airport shuttle?", topic: "Other" },
  { text: "Is there a spa menu I can see?", topic: "Pool & Spa" },
  { text: "Do you have vegan dinner options?", topic: "Restaurant" },
  { text: "Can I book the terrace for a small wedding?", topic: "Other" },
  { text: "Is there an EV charger on site?", topic: "Parking" },
  { text: "Can I get a late check-out until 4 pm?", topic: "Check-in/out" },
  { text: "Do you offer a kids club in summer?", topic: "Other" },
  { text: "Can someone babysit on Saturday night?", topic: "Other" },
];

const PEOPLE = [
  { name: "Maya Fernandez", email: "maya.fernandez@example.com" },
  { name: "Tom Becker", email: "tom.becker@example.com" },
  { name: "Aiko Tanaka", email: "aiko.t@example.com" },
  { name: "Liam O'Connor", email: "liam.oconnor@example.com" },
  { name: "Priya Nair", email: "priya.nair@example.com" },
  { name: "Sofia Rossi", email: "sofia.rossi@example.com" },
  { name: "Daniel Okafor", email: "d.okafor@example.com" },
];

function rng(seed: number) {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Believable, fully fictional starting data. Deterministic shape, times relative to `now`. */
export function createSeed(now: number): MockState {
  const rand = rng(42);
  const pick = <T,>(items: T[]) => items[Math.floor(rand() * items.length)];
  const state: MockState = { version: 1, updatedAt: now, sessions: [], questions: [], contacts: [], file: null };
  const DAY = 86_400_000;
  let contactIndex = 0;

  for (let s = 0; s < 34; s++) {
    const sessionId = `s-seed-${s}`;
    let at = now - (6.5 - (s / 34) * 6.3) * DAY + rand() * 3_600_000;
    state.sessions.push({ id: sessionId, startedAt: at });
    const count = 2 + Math.floor(rand() * 4);
    for (let q = 0; q < count; q++) {
      at += 40_000 + rand() * 150_000;
      const unanswered = rand() < 0.17;
      const template = unanswered ? pick(UNANSWERED) : pick(ANSWERED);
      const id = `q-seed-${s}-${q}`;
      state.questions.push({ id, sessionId, text: template.text, topic: template.topic, answered: !unanswered, at });
      if (unanswered && rand() < 0.6) {
        const person = PEOPLE[contactIndex % PEOPLE.length];
        state.contacts.push({
          id: `c-seed-${contactIndex}`, questionId: id, name: person.name, email: person.email,
          phone: `+1 555 01${String(10 + contactIndex * 7).slice(-2).padStart(2, "0")}`, at: at + 60_000,
        });
        contactIndex++;
      }
    }
  }
  state.questions.sort((a, b) => a.at - b.at);
  state.file = { name: "Seaview-Hotel-Guest-Guide.pdf", size: 2_516_582, uploadedAt: now - 2 * DAY };
  return state;
}
