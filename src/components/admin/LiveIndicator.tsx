"use client";

import { useReducedMotion } from "framer-motion";

export function LiveIndicator({ updatedAt, connected = true }: { updatedAt: number; connected?: boolean }) {
  const reduced = useReducedMotion();
  return <p className="flex h-10 items-center gap-2 rounded-full border bg-card px-4 text-sm text-muted-foreground">
    <span className="relative flex size-2.5" aria-hidden="true">
      {connected && !reduced && <span className="absolute inline-flex size-full animate-ping rounded-full bg-chart-1 opacity-60" />}
      <span className={`relative inline-flex size-2.5 rounded-full ${connected ? "bg-chart-1" : "bg-muted-foreground"}`} />
    </span>
    <span className="font-medium text-foreground">{connected ? "Live" : "Reconnecting"}</span>
    <span className="hidden sm:inline">· updated {new Date(updatedAt).toLocaleTimeString()}</span>
    <span className="sr-only sm:hidden">updated {new Date(updatedAt).toLocaleTimeString()}</span>
  </p>;
}
