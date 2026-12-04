"use client";

import { motion, useReducedMotion } from "framer-motion";
import { BarChart3 } from "lucide-react";
import { Card } from "@/components/ui/card";


export function TopicChart({ counts }: { counts: { topic: string; count: number }[] }) {
  const reduced = useReducedMotion();
  const max = Math.max(...counts.map((c) => c.count), 1);
  return <Card id="topics" className="scroll-mt-6 gap-4 rounded-2xl px-6 py-6">
    <div><h2 id="topic-chart-title" className="text-base font-semibold tracking-tight">Top topics</h2><p className="text-xs text-muted-foreground">Where guests need help the most</p></div>
    {counts.every((item) => item.count === 0)
      ? <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
          <BarChart3 className="size-8" aria-hidden="true" />
          <p>No questions yet. Chat as a guest and topics will appear here.</p>
        </div>
      : <ul aria-labelledby="topic-chart-title" className="space-y-3">
          {counts.map(({ topic, count }) => <li key={topic} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3 text-sm">
            <span>{topic}</span>
            <span className="h-3 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <motion.span className="block h-full rounded-full bg-chart-1" initial={false}
                animate={{ width: `${(count / max) * 100}%` }} transition={{ duration: reduced ? 0 : 0.5 }} />
            </span>
            <span className="text-right tabular-nums"><span className="sr-only">{topic}: </span>{count}<span className="sr-only"> questions</span></span>
          </li>)}
        </ul>}
  </Card>;
}
