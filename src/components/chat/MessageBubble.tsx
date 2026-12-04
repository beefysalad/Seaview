"use client";

import { motion, useReducedMotion } from "framer-motion";

import type { ConversationMessage } from "@/lib/chat/contracts";
export type ChatMessage = ConversationMessage;

export function MessageBubble({ message }: { message: ChatMessage }) {
  const reduced = useReducedMotion();
  const user = message.role === "user";
  return (
    <motion.div initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }} className={user ? "flex justify-end" : "flex justify-start"}>
      <div className={`max-w-[88%] sm:max-w-[78%] ${user ? "text-right" : ""}`}>
        <p className="mb-1.5 text-xs text-muted-foreground">{user ? "You" : "Seaview assistant"}</p>
        <p className={`whitespace-pre-wrap break-words rounded-[20px] px-[18px] py-3.5 text-left text-[15px] leading-[1.65] ${user ? "rounded-br-md bg-ink text-white" : "rounded-bl-md bg-muted text-foreground"}`}>{message.content}</p>
        {!user && !!message.sources?.length && <details className="mt-2 text-xs text-muted-foreground">
          <summary className="flex min-h-8 cursor-pointer flex-wrap items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"><span className="sr-only">Sources</span>{Array.from(new Set(message.sources.map((source) => source.pageNumber))).map((page) => <span key={page} className="rounded-full border bg-card px-2.5 py-1">Guest guide · p. {page}</span>)}</summary>
          <ul className="mt-2 space-y-3">
            {message.sources.map((source, index) => <li key={`${source.chunkId}-${index}`} className="break-words">
              <p className="font-medium">{source.filename} · Page {source.pageNumber}</p>
              <blockquote className="mt-1">“{source.quote}”</blockquote>
            </li>)}
          </ul>
        </details>}
      </div>
    </motion.div>
  );
}
