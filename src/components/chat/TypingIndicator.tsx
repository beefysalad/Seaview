"use client";

import { motion, useReducedMotion } from "framer-motion";

export function TypingIndicator() {
  const reduced = useReducedMotion();
  return (
    <div role="status" className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="flex gap-1.5 rounded-[20px] rounded-bl-md bg-muted px-5 py-4" aria-hidden="true">
        {[0, 1, 2].map((dot) => <motion.span key={dot} className="size-1.5 rounded-full bg-primary"
          animate={reduced ? undefined : { y: [0, -4, 0] }}
          transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.15 }} />)}
      </span>
      <span>Checking the hotel guide…</span>
    </div>
  );
}
