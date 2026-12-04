import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ChatWindow } from "@/components/chat/ChatWindow";
import Image from "next/image";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata: Metadata = { title: "Chat | Seaview Hotel" };

export default function ChatPage() {
  return <main className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col gap-4 px-4 py-4 sm:px-8 sm:pb-8">
    <nav aria-label="Page" className="flex items-center justify-between">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <ArrowLeft className="size-4" aria-hidden="true" />Back to Seaview
      </Link>
      <ThemeToggle />
    </nav>
    <h1 className="sr-only lg:hidden">Seaview guest chat</h1>
    <div className="grid w-full flex-1 gap-12 lg:grid-cols-12 lg:items-stretch">
      <aside className="hidden min-w-0 flex-col gap-5 pt-6 lg:col-span-4 lg:flex">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Guest companion</p>
        <h1 className="text-[56px] font-semibold leading-[1.04] tracking-tight">Settle in. We’re here to help.</h1>
        <p className="text-base leading-7 text-muted-foreground">Ask about your stay. Answers come straight from Seaview’s guest guide, with the page they came from.</p>
        <Image src="/assets/room2.jpg" alt="Standard room with a balcony over the bay" width={640} height={440} sizes="(min-width: 1200px) 380px, 33vw" className="mt-2 h-[220px] w-full rounded-[20px] object-cover" />
      </aside>
      <ChatWindow />
    </div>
  </main>;
}
