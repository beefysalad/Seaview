"use client";

import { Card } from "@/components/ui/card";
import type { DayPoint } from "@/lib/stats";

const X0 = 40, X1 = 600, Y0 = 220, Y1 = 28;

export function TrendChart({ days }: { days: DayPoint[] }) {
  const max = Math.max(4, ...days.map((d) => Math.max(d.answered, d.unanswered)));
  const top = Math.ceil(max / 4) * 4;
  const x = (i: number) => X0 + (i * (X1 - X0)) / Math.max(days.length - 1, 1);
  const y = (v: number) => Y0 - (v / top) * (Y0 - Y1);
  const line = (pick: (d: DayPoint) => number) => days.map((d, i) => `${x(i).toFixed(1)},${y(pick(d)).toFixed(1)}`).join(" ");
  const answered = line((d) => d.answered);
  const ticks = [0, 1, 2, 3, 4].map((n) => (top / 4) * n);
  const peak = days.reduce((best, d) => (d.answered > best.answered ? d : best), days[0]);
  return <Card className="gap-4 rounded-2xl px-6 py-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-base font-semibold tracking-tight">Questions over time</h2><p className="text-xs text-muted-foreground">Answered and unanswered per day</p></div>
      <ul className="flex gap-4 text-xs text-muted-foreground">
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm bg-chart-1" />Answered</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm bg-chart-2" />Unanswered</li>
      </ul>
    </div>
    <svg viewBox="0 0 640 256" className="h-auto w-full" role="img"
      aria-label={`Line chart of questions per day, ${days[0].label} to ${days[days.length - 1].label}. Most answered in one day: ${peak.answered} on ${peak.label}.`}>
      <defs><linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--chart-1)" stopOpacity="0.22" /><stop offset="1" stopColor="var(--chart-1)" stopOpacity="0" />
      </linearGradient></defs>
      {ticks.map((v) => <g key={v}>
        <line x1={X0} x2={X1 + 20} y1={y(v)} y2={y(v)} className="stroke-border" />
        <text x={X0 - 10} y={y(v) + 4} textAnchor="end" fontSize="11" className="fill-muted-foreground">{v}</text>
      </g>)}
      <polygon points={`${X0},${Y0} ${answered} ${x(days.length - 1)},${Y0}`} fill="url(#trend-fill)" />
      <polyline points={answered} fill="none" className="stroke-chart-1" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={line((d) => d.unanswered)} fill="none" className="stroke-chart-2" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {days.map((d, i) => <g key={d.label}>
        <circle cx={x(i)} cy={y(d.answered)} r="3.5" className="fill-card stroke-chart-1" strokeWidth="2" />
        <circle cx={x(i)} cy={y(d.unanswered)} r="3.5" className="fill-card stroke-chart-2" strokeWidth="2" />
        <text x={x(i)} y="244" textAnchor="middle" fontSize="11" className="fill-muted-foreground">{d.label}</text>
      </g>)}
    </svg>
    <table className="sr-only">
      <caption>Questions per day</caption>
      <thead><tr><th scope="col">Day</th><th scope="col">Answered</th><th scope="col">Unanswered</th></tr></thead>
      <tbody>{days.map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td>{d.answered}</td><td>{d.unanswered}</td></tr>)}</tbody>
    </table>
  </Card>;
}
