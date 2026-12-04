"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Waves } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessageBubble, type ChatMessage } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";
import { SuggestedQuestions } from "./SuggestedQuestions";
import { ChatInput } from "./ChatInput";
import { ContactForm } from "./ContactForm";
import type { ChatInput as ChatRequest, ChatReply, HistoryReply } from "@/lib/chat/contracts";

const SESSION_KEY = "seaview-chat-session";
const welcome: ChatMessage = { id: "welcome", role: "assistant", content: "Welcome to Seaview Hotel.\n\nAsk me about your stay and I’ll use the hotel’s information guide to answer. If it doesn’t contain the answer, I’ll let you know." };

export function ChatWindow() {
  const [messages, setMessages] = useState<ChatMessage[]>([welcome]);
  const [waiting, setWaiting] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<ChatRequest | null>(null);
  const sessionId = useRef<string | null>(null);
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const requestAbort = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const loadConversation = useCallback((signal?: AbortSignal) => {
    return Promise.resolve().then(async () => {
      if (signal?.aborted) return;
      if (!sessionId.current) {
        try { sessionId.current = sessionStorage.getItem(SESSION_KEY); } catch { /* Session remains in memory if storage is blocked. */ }
        if (!sessionId.current || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(sessionId.current)) {
          sessionId.current = crypto.randomUUID();
          try { sessionStorage.setItem(SESSION_KEY, sessionId.current); } catch { /* In-memory session still works. */ }
        }
      }
      const response = await fetch("/api/chat", { headers: { "X-Chat-Session": sessionId.current }, cache: "no-store", signal });
      if (!response.ok) throw new Error("Could not load your conversation. Please try again.");
      const history: HistoryReply = await response.json();
      if (signal?.aborted) return;
      setMessages([welcome, ...history.messages]);
      setReady(true);
      setActiveSession(sessionId.current);
      setFailed(history.pending ? { sessionId: sessionId.current, requestId: history.pending.requestId, message: history.pending.message } : null);
      setError(history.pending ? history.pending.status === "PENDING" ? "Your last question is still processing. Check its response below." : "Your last question did not finish. You can retry it below." : null);
    }).catch((err) => { if (!signal?.aborted) setError(err instanceof Error ? err.message : "Could not load your conversation."); });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadConversation(controller.signal);
    return () => { controller.abort(); requestAbort.current?.abort(); };
  }, [loadConversation]);

  useEffect(() => {
    const viewport = scroll.current?.querySelector('[data-slot="scroll-area-viewport"]');
    viewport?.scrollTo({ top: viewport.scrollHeight, behavior: reduced ? "instant" : "smooth" });
  }, [messages, waiting, reduced]);

  useEffect(() => {
    const viewport = scroll.current?.querySelector('[data-slot="scroll-area-viewport"]');
    if (!viewport) return;
    const observer = new ResizeObserver(() => {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior: "instant" });
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  async function perform(input: ChatRequest, append: boolean) {
    if (busy.current) return;
    busy.current = true;
    setWaiting(true); setError(null); setFailed(null);
    if (append) setMessages((current) => [...current, { id: input.requestId, role: "user", content: input.message }]);
    const controller = new AbortController();
    requestAbort.current = controller;
    const timer = setTimeout(() => controller.abort(), 200_000);
    try {
      let response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: controller.signal });
      let result: ChatReply = await response.json();
      // Dispatch returns 202 immediately; poll the database-backed reply (1s, then 2s) until it settles.
      for (let polls = 0; response.ok && result.status === "PENDING"; polls++) {
        await new Promise<void>((resolve, reject) => {
          const wait = setTimeout(resolve, polls < 5 ? 1000 : 2000);
          controller.signal.addEventListener("abort", () => { clearTimeout(wait); reject(new DOMException("Aborted", "AbortError")); }, { once: true });
        });
        response = await fetch(`/api/chat?requestId=${input.requestId}`, { headers: { "X-Chat-Session": input.sessionId }, cache: "no-store", signal: controller.signal });
        result = await response.json();
      }
      if (!response.ok || result.status === "FAILED" || !result.answer) throw new Error(result.error ?? "The assistant could not finish its answer. Please retry.");
      setMessages((current) => [...current.filter((m) => m.id !== `${result.questionId}-answer`), {
        id: `${result.questionId}-answer`, role: "assistant", content: result.answer!, sources: result.sources,
        contactForQuestionId: result.offerContact ? result.questionId : undefined,
      }]);
    } catch (err) {
      setFailed(input);
      setError(controller.signal.aborted ? "The response took too long. Retry to check your question without sending it twice." : err instanceof Error ? err.message : "Connection lost. Please retry your question.");
    } finally {
      clearTimeout(timer); busy.current = false; setWaiting(false);
    }
  }

  function send(message: string) {
    if (!ready || !sessionId.current || !message.trim()) return;
    void perform({ sessionId: sessionId.current, requestId: crypto.randomUUID(), message: message.trim() }, true);
  }

  function newConversation() {
    if (busy.current) return;
    sessionId.current = crypto.randomUUID();
    try { sessionStorage.setItem(SESSION_KEY, sessionId.current); } catch { /* Use memory. */ }
    setActiveSession(sessionId.current);
    setMessages([welcome]); setError(null); setFailed(null); setReady(true);
  }

  return <Card className="flex h-[min(760px,calc(100dvh-6rem))] min-h-[520px] lg:h-auto lg:min-h-[720px] w-full gap-0 rounded-[28px] py-0 lg:col-span-8">
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-7 sm:py-5">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink text-white"><Waves className="size-[22px]" aria-hidden="true" /></span>
        <div><h2 className="text-[22px] font-semibold tracking-tight">Seaview Hotel</h2><p className="text-[13px] text-muted-foreground">Your guest companion</p></div>
      </div>
      <div className="flex items-center gap-3">
      <span className="inline-flex items-center gap-2 text-[13px] text-muted-foreground"><span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />Online</span>
      <Button variant="ghost" disabled={waiting || !ready} onClick={newConversation} className="min-h-11 text-sm">New conversation</Button>
      </div>
    </header>
    <ScrollArea ref={scroll} className="min-h-0 flex-1">
      <div className="px-5 py-6 sm:px-7 sm:py-7">
        <div role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" className="space-y-[18px]">
          {messages.map((message) => <div key={message.id} className="space-y-3">
            <MessageBubble message={message} />
            {message.contactForQuestionId && activeSession && <div className="max-w-[88%] sm:max-w-[78%]"><ContactForm questionId={message.contactForQuestionId} sessionId={activeSession} saved={message.contactSaved} /></div>}
          </div>)}
        </div>
        {waiting && <div className="mt-5"><TypingIndicator /></div>}
      </div>
    </ScrollArea>
    <div className="shrink-0 space-y-3 border-t px-5 pb-5 pt-4 sm:px-7 sm:pb-6">
      {!ready && !error && <p role="status" className="text-sm text-muted-foreground">Loading conversation…</p>}
      {error && <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{error}</p>
        {failed ? <Button variant="outline" disabled={waiting} onClick={() => void perform(failed, false)}>Retry / check response</Button> : !ready && <Button variant="outline" onClick={() => void loadConversation()}>Try loading again</Button>}
      </div>}
      <SuggestedQuestions disabled={waiting || !ready || !!failed} onSend={send} />
      <ChatInput disabled={waiting || !ready || !!failed} onSend={send} />
      <p className="text-center text-xs leading-5 text-muted-foreground">Answers come from Seaview’s guest guide · Sources included</p>
    </div>
  </Card>;
}
