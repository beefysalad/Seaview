import Link from "next/link";
import { BookOpen, HelpCircle, LayoutGrid, MessageCircle, Waves } from "lucide-react";

const ITEMS = [
  { href: "#overview", label: "Overview", icon: LayoutGrid, current: true },
  { href: "#unanswered", label: "Unanswered", icon: HelpCircle },
  { href: "#knowledge-base", label: "Knowledge base", icon: BookOpen },
];
const link = "flex min-h-11 items-center gap-3 whitespace-nowrap rounded-xl px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-white/40";

export function Sidebar() {
  return <aside className="bg-ink text-white lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0">
    <div className="flex flex-col gap-3 p-3 lg:h-full lg:gap-7 lg:px-4 lg:py-7">
      <Link href="/" aria-label="Seaview Hotel home" className="flex items-center gap-2.5 rounded-xl px-2 py-1 text-2xl font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-white/40">
        <Waves className="size-6 text-chart-1" aria-hidden="true" />Seaview
      </Link>
      <nav aria-label="Dashboard sections" className="flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap">
        {ITEMS.map(({ href, label, icon: Icon, current }) => <a key={href} href={href} aria-current={current ? "page" : undefined}
          className={`${link} ${current ? "bg-white/15 font-semibold text-white" : "text-white/75 hover:bg-white/10 hover:text-white"}`}>
          <Icon className="size-[18px]" aria-hidden="true" />{label}</a>)}
        <Link href="/chat" className={`${link} text-white/75 hover:bg-white/10 hover:text-white`}>
          <MessageCircle className="size-[18px]" aria-hidden="true" />Open guest chat</Link>
      </nav>
    </div>
  </aside>;
}
