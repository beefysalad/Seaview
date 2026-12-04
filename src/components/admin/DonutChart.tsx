"use client";

import { Card } from "@/components/ui/card";

const R = 60;
const C = 2 * Math.PI * R;

export function DonutChart({ answered, unanswered }: { answered: number; unanswered: number }) {
  const total = answered + unanswered;
  const pct = total === 0 ? 0 : (answered / total) * 100;
  return <Card className="gap-4 rounded-2xl px-6 py-6">
    <div><h2 className="text-base font-semibold tracking-tight">Answered vs unanswered</h2><p className="text-xs text-muted-foreground">Among {total} completed responses</p></div>
    <div className="flex flex-wrap items-center justify-center gap-6 py-2">
      <svg width="170" height="170" viewBox="0 0 170 170" role="img"
        aria-label={total === 0 ? "No completed responses yet" : `Donut chart: ${pct.toFixed(1)} percent answered, ${(100 - pct).toFixed(1)} percent unanswered`}>
        <circle cx="85" cy="85" r={R} fill="none" strokeWidth="22" className={total === 0 ? "stroke-muted" : "stroke-chart-2"} />
        {total > 0 && <circle cx="85" cy="85" r={R} fill="none" strokeWidth="22" className="stroke-chart-1"
          strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 85 85)" />}
        <text x="85" y="84" textAnchor="middle" fontSize="26" fontWeight="600" className="fill-foreground">{total === 0 ? "–" : `${pct.toFixed(1)}%`}</text>
        <text x="85" y="104" textAnchor="middle" fontSize="12" className="fill-muted-foreground">answered</text>
      </svg>
      <ul className="space-y-3 text-sm">
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm bg-chart-1" />Answered <strong className="font-semibold">{answered}</strong></li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm bg-chart-2" />Unanswered <strong className="font-semibold">{unanswered}</strong></li>
      </ul>
    </div>
  </Card>;
}
