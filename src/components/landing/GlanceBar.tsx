const items = [
  ["Check-in", "from 3 pm"], ["Check-out", "by 11 am"], ["Breakfast", "7 – 10 am"], ["Parking", "Complimentary"],
];

export function GlanceBar() {
  return <section id="stay" aria-label="At a glance" className="grid scroll-mt-6 grid-cols-2 border-y lg:grid-cols-4">
    {items.map(([label, value], i) => <div key={label} className={`py-7 pr-6 ${i % 2 === 1 ? "border-l pl-6" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} ${i > 0 ? "lg:border-l lg:pl-6" : ""}`}>
      <p className="mb-1.5 text-xs uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tracking-tight sm:text-[28px]">{value}</p>
    </div>)}
  </section>;
}
