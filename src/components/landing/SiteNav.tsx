import Link from "next/link";
import { Waves } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

const links = [
  { href: "#rooms", label: "Rooms" },
  { href: "#stay", label: "The stay" },
  { href: "#assistant", label: "Guest assistant" },
];
const focus = "outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function SiteNav() {
  return <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 sm:py-[22px]">
    <Link href="/" aria-label="Seaview Hotel home" className={`flex items-center gap-2.5 rounded-lg text-2xl font-medium tracking-tight sm:text-[28px] ${focus}`}>
      <Waves className="size-[30px] text-primary" strokeWidth={1.6} aria-hidden="true" />Seaview</Link>
    <nav aria-label="Primary" className="order-last flex w-full gap-x-8 overflow-x-auto text-sm text-muted-foreground md:order-none md:w-auto">
      {links.map(({ href, label }) => <a key={label} href={href} className={`whitespace-nowrap rounded py-3 hover:text-foreground ${focus}`}>{label}</a>)}
    </nav>
    <div className="flex items-center gap-2">
      <Link href="/admin" className={`inline-flex min-h-11 items-center rounded-full px-3.5 text-sm text-muted-foreground hover:text-foreground ${focus}`}>Staff</Link>
      <Link href="/chat" className={`inline-flex min-h-11 items-center rounded-full bg-ink px-6 text-sm font-semibold text-ink-foreground hover:brightness-110 ${focus}`}>Chat with us</Link>
      <ThemeToggle />
    </div>
  </header>;
}
