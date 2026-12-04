"use client";

import type { ReactNode } from "react";
import { HelpCircle, Mail, MessageSquare, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { DayPoint } from "@/lib/stats";
import { AnimatedNumber } from "./AnimatedNumber";
import { Sparkline } from "./Sparkline";

function Kpi({ icon, label, hint, series, tone, numberTone = "", children }: { icon: ReactNode; label: string; hint: ReactNode; series: number[]; tone: string; numberTone?: string; children: ReactNode }) {
  return <Card className="gap-3 rounded-2xl px-5 py-5 sm:px-[22px]">
    <div className="flex items-center justify-between gap-2">
      <p className="text-sm text-muted-foreground">{label}</p>
      <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground [&_svg]:size-4">{icon}</span>
    </div>
    <p className={`text-4xl font-semibold leading-none tracking-tight tabular-nums lg:text-[44px]${numberTone ? ` ${numberTone}` : ""}`}>{children}</p>
    <div className="flex items-end justify-between gap-3">
      <p className="text-xs text-muted-foreground">{hint}</p>
      <Sparkline values={series} className={`shrink-0 ${tone}`} />
    </div>
  </Card>;
}

export function StatCards({ sessions, questions, unanswered, contacts, days }: { sessions: number; questions: number; unanswered: number; contacts: number; days: DayPoint[] }) {
  const percent = questions === 0 ? 0 : (unanswered / questions) * 100;
  return <section aria-label="Key numbers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <Kpi icon={<Users aria-hidden="true" />} label="Chat sessions" hint="All time · 7-day trend" series={days.map((d) => d.sessions)} tone="text-chart-1">
      <AnimatedNumber value={sessions} /></Kpi>
    <Kpi icon={<MessageSquare aria-hidden="true" />} label="Total questions" hint="All time · 7-day trend" series={days.map((d) => d.questions)} tone="text-chart-1">
      <AnimatedNumber value={questions} /></Kpi>
    <Kpi icon={<HelpCircle aria-hidden="true" />} label="Unanswered" hint={<><AnimatedNumber value={percent} decimals={1} />% of all questions</>} series={days.map((d) => d.unanswered)} tone="text-chart-2" numberTone="text-chart-2">
      <AnimatedNumber value={unanswered} /></Kpi>
    <Kpi icon={<Mail aria-hidden="true" />} label="Contact requests" hint="Left by guests" series={days.map((d) => d.contacts)} tone="text-chart-1">
      <AnimatedNumber value={contacts} /></Kpi>
  </section>;
}
