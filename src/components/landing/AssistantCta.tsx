import Link from "next/link";
import { Waves } from "lucide-react";

export function AssistantCta() {
  return <section id="assistant" aria-labelledby="assistant-title" className="my-16 grid scroll-mt-6 items-center gap-10 rounded-[32px] bg-ink p-8 text-ink-foreground sm:p-12 lg:my-24 lg:grid-cols-2 lg:gap-12 lg:p-16 dark:border">
    <div className="flex min-w-0 flex-col gap-5">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8cc4f0]">Guest assistant</p>
      <h2 id="assistant-title" className="text-4xl font-semibold leading-[1.08] tracking-[-0.02em] sm:text-5xl">Questions before you arrive?</h2>
      <p className="text-[17px] leading-relaxed text-[#c3d3e4]">Ask about check-in, breakfast, parking, rooms or prices. Answers come from our guide. If we don&rsquo;t know, the front desk follows up.</p>
      <div className="pt-2">
        <Link href="/chat" className="inline-flex min-h-[52px] items-center rounded-full bg-[#f3f7fb] px-7 text-base font-semibold text-[#0b1f33] outline-none hover:brightness-95 focus-visible:ring-4 focus-visible:ring-white/60">Open the chat</Link>
      </div>
    </div>
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-3 rounded-3xl bg-card p-6 text-card-foreground">
      <div className="flex items-center gap-3 border-b pb-3.5"><span className="flex size-9 items-center justify-center rounded-full bg-ink text-ink-foreground"><Waves className="size-[18px]" strokeWidth={1.8} /></span>
        <div><p className="text-sm font-semibold">Seaview assistant</p><p className="text-xs text-muted-foreground">Online</p></div></div>
      <p className="max-w-[80%] self-end rounded-[18px] rounded-br-sm bg-ink px-4 py-3 text-sm text-ink-foreground">What time is breakfast?</p>
      <p className="max-w-[85%] rounded-[18px] rounded-bl-sm bg-muted px-4 py-3 text-sm leading-relaxed">Breakfast is served from 7 to 10 am in the Seaview dining room.</p>
    </div>
  </section>;
}
