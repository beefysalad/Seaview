"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { DashboardSnapshot } from "@/lib/stats";
import { DonutChart } from "./DonutChart";
import { KnowledgeBaseCard } from "./KnowledgeBaseCard";
import { LiveIndicator } from "./LiveIndicator";
import { Sidebar } from "./Sidebar";
import { StatCards } from "./StatCards";
import { ToastProvider } from "./Toaster";
import { TopicChart } from "./TopicChart";
import { TrendChart } from "./TrendChart";
import { UnansweredTable } from "./UnansweredTable";

function Dashboard() {
  const [state, setState] = useState<DashboardSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState(0);
  useEffect(() => {
    const source = new EventSource("/api/admin/stats/stream");
    let lastSeen = Date.now();
    source.addEventListener("snapshot", (event) => {
      try {
        const snapshot: DashboardSnapshot = JSON.parse(event.data);
        setState(snapshot); setConnected(true); setError(null); lastSeen = Date.now();
      } catch { setConnected(false); setError("Could not read the latest statistics. Reconnect to try again."); }
    });
    const disconnected = () => { setConnected(false); setError("Live updates interrupted. Reconnecting automatically…"); };
    source.addEventListener("unavailable", disconnected);
    source.onerror = disconnected;
    const offline = () => { source.close(); setConnected(false); setError("You’re offline. Live updates will resume when you reconnect."); };
    const online = () => setConnection((value) => value + 1);
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    const watchdog = setInterval(() => { if (Date.now() - lastSeen > 12_000) disconnected(); }, 3000);
    return () => {
      source.close(); clearInterval(watchdog);
      window.removeEventListener("offline", offline); window.removeEventListener("online", online);
    };
  }, [connection]);
  const reconnect = () => { setConnected(false); setError(null); setConnection((value) => value + 1); };
  return <>
    {state && <p className="sr-only" aria-live="polite" aria-atomic="true">
      {state.totals.sessions} chat sessions, {state.totals.questions} questions, {state.totals.unanswered} unanswered.
    </p>}
    <header id="overview" className="flex scroll-mt-6 flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-[44px] lg:leading-[1.1]">What guests are asking</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">What guests are asking Seaview Hotel. Totals are all time; trends show the last seven days in Manila time.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {state && <LiveIndicator updatedAt={state.updatedAt} connected={connected} />}
        <Button variant="outline" className="h-10 gap-2 rounded-full px-4" onClick={reconnect}><RefreshCw aria-hidden="true" />Reconnect</Button>
        <ThemeToggle />
      </div>
    </header>
    {error && <p role="alert" className="text-sm text-destructive">{error}{state ? " Showing the last received data." : ""}</p>}
    {!state ? <p role="status" className="py-12 text-center text-sm text-muted-foreground">{error ? "Statistics are unavailable. Use Reconnect to try again." : "Loading live statistics…"}</p> : <>
      <StatCards sessions={state.totals.sessions} questions={state.totals.questions} unanswered={state.totals.unanswered} contacts={state.totals.contacts} days={state.days} />
      {(state.totals.pending > 0 || state.totals.failed > 0) && <p className="text-sm text-muted-foreground">{state.totals.pending} questions processing · {state.totals.failed} response failures. These are included in total questions, but excluded from answered and unanswered results.</p>}
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <TrendChart days={state.days} />
        <DonutChart answered={state.totals.answered} unanswered={state.totals.unanswered} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <TopicChart counts={state.topics} />
        <KnowledgeBaseCard />
      </div>
      <UnansweredTable questions={state.unanswered} total={state.totals.unanswered} />
    </>}
  </>;
}

export function AdminDashboard() {
  return <ToastProvider>
    <div className="min-h-dvh bg-background text-foreground lg:flex">
      <Sidebar />
      <main className="mx-auto flex min-w-0 w-full max-w-[1200px] flex-1 flex-col gap-6 p-4 sm:p-8 lg:gap-8 lg:px-12 lg:py-10"><Dashboard /></main>
    </div>
  </ToastProvider>;
}
