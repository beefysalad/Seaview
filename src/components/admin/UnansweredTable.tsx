"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { UnansweredRow } from "@/lib/stats";

type Filter = "all" | "contacted" | "none";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" }, { id: "contacted", label: "Contact saved" }, { id: "none", label: "No contact" },
];

export function UnansweredTable({ questions, total }: { questions: UnansweredRow[]; total: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const all = questions.map((q) => ({ q, contact: q.contact }));
  const needle = query.trim().toLowerCase();
  const rows = all.filter(({ q, contact }) =>
    (filter === "all" || (filter === "contacted") === Boolean(contact)) &&
    (needle === "" || q.text.toLowerCase().includes(needle) || (contact?.name.toLowerCase().includes(needle) ?? false)));
  const dash = <span className="text-muted-foreground">—</span>;
  return <Card id="unanswered" className="scroll-mt-6 gap-4 rounded-2xl px-6 py-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-base font-semibold">Unanswered questions &amp; contact requests</h2>
        <p className="text-xs text-muted-foreground">Showing latest {all.length} of {total} unanswered · newest first. Email delivery is a placeholder.</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block">
          <span className="sr-only">Search questions</span>
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions"
            className="h-10 w-52 rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40" />
        </label>
        <div role="group" aria-label="Filter by contact status" className="flex flex-wrap gap-1.5">
          {FILTERS.map(({ id, label }) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
            className={`h-10 rounded-full border px-4 text-xs font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 ${filter === id ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-muted"}`}>{label}</button>)}
        </div>
      </div>
    </div>
    <p role="status" className="sr-only">{rows.length} rows shown</p>
    {rows.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">{all.length === 0 ? "No unanswered questions yet." : "No questions match."}</p>
      : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Unanswered questions table">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead><tr className="bg-muted/60 text-xs uppercase tracking-widest text-muted-foreground">
              {["Time", "Question", "Name", "Phone", "Email", "Status"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-semibold">{h}</th>)}
            </tr></thead>
            <tbody>{rows.map(({ q, contact }) => <tr key={q.id} className="border-t align-top">
              <td className="whitespace-nowrap px-3 py-4 text-muted-foreground">{new Date(q.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</td>
              <td className="min-w-60 px-3 py-4">{q.text}</td>
              <td className="px-3 py-4">{contact?.name ?? dash}</td>
              <td className="whitespace-nowrap px-3 py-4">{contact?.phone ?? dash}</td>
              <td className="break-all px-3 py-4">{contact?.email ?? dash}</td>
              <td className="px-3 py-4">{contact
                ? <span className="whitespace-nowrap rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">Contact saved</span>
                : <span className="whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">No contact</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>}
  </Card>;
}
