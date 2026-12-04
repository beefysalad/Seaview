import { useSyncExternalStore } from "react";
import { z } from "zod";
import { createSeed } from "./mock-seed";

export const TOPICS = ["Rooms", "Restaurant", "Pool & Spa", "Parking", "Check-in/out", "Prices", "Other"] as const;
export type Topic = (typeof TOPICS)[number];

const stateSchema = z.object({
  version: z.literal(1),
  updatedAt: z.number(),
  sessions: z.array(z.object({ id: z.string(), startedAt: z.number() })),
  questions: z.array(z.object({
    id: z.string(), sessionId: z.string(), text: z.string(),
    topic: z.enum(TOPICS), answered: z.boolean(), at: z.number(),
  })),
  contacts: z.array(z.object({
    id: z.string(), questionId: z.string(), name: z.string(),
    phone: z.string(), email: z.string(), at: z.number(),
  })),
  file: z.object({ name: z.string(), size: z.number(), uploadedAt: z.number() }).nullable(),
});

export type MockState = z.infer<typeof stateSchema>;
export type Question = MockState["questions"][number];
export type ContactRequest = MockState["contacts"][number];
export type KnowledgeFile = NonNullable<MockState["file"]>;

const KEY = "seaview-demo-v1";
const listeners = new Set<() => void>();
let cache: MockState | null = null;
let listening = false;

function read(): MockState | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = stateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function write(state: MockState) {
  try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked: stay in memory */ }
}

function emit() { listeners.forEach((listener) => listener()); }

function getSnapshot(): MockState {
  if (!cache) {
    const stored = read();
    cache = stored ?? createSeed(Date.now());
    if (!stored) write(cache);
  }
  return cache;
}

function commit(next: MockState) {
  cache = { ...next, updatedAt: Date.now() };
  write(cache);
  emit();
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== KEY) return;
  const stored = read();
  cache = stored ?? createSeed(Date.now());
  if (!stored) write(cache);
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!listening) { window.addEventListener("storage", onStorage); listening = true; }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && listening) { window.removeEventListener("storage", onStorage); listening = false; }
  };
}

/** Returns null during server render / hydration, then the live state. */
export function useMockStore(): MockState | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function recordQuestion(input: { sessionId: string; text: string; topic: Topic; answered: boolean }): Question {
  const state = getSnapshot();
  const now = Date.now();
  const question: Question = { id: crypto.randomUUID(), at: now, ...input };
  const known = state.sessions.some((session) => session.id === input.sessionId);
  commit({
    ...state,
    sessions: known ? state.sessions : [...state.sessions, { id: input.sessionId, startedAt: now }],
    questions: [...state.questions, question],
  });
  return question;
}

export function addContactRequest(input: { questionId: string; name: string; phone: string; email: string }) {
  const state = getSnapshot();
  commit({ ...state, contacts: [...state.contacts, { id: crypto.randomUUID(), at: Date.now(), ...input }] });
}

export function setKnowledgeFile(file: KnowledgeFile) {
  commit({ ...getSnapshot(), file });
}

export function resetDemoData() {
  commit(createSeed(Date.now()));
}
