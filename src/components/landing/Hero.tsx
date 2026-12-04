"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";

const cta = "inline-flex min-h-14 items-center gap-2.5 rounded-full px-7 text-base outline-none transition focus-visible:ring-4 focus-visible:ring-ring/40";

export function Hero() {
  const reduced = useReducedMotion();
  const item = (delay: number) => ({
    initial: reduced ? (false as const) : { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, delay, ease: "easeOut" as const },
  });
  return <section aria-labelledby="hero-title" className="grid items-end gap-10 pb-16 pt-6 lg:grid-cols-12 lg:gap-6 lg:pb-[72px]">
    <div className="flex min-w-0 flex-col gap-6 lg:col-span-5 lg:pb-4">
      <motion.p {...item(0)} className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">A fictional coastal retreat</motion.p>
      <motion.h1 id="hero-title" {...item(0.1)} className="text-5xl font-semibold leading-[1.02] tracking-[-0.025em] sm:text-6xl lg:text-7xl">Wake up to the sea.</motion.h1>
      <motion.p {...item(0.2)} className="max-w-[440px] text-base leading-relaxed text-muted-foreground sm:text-lg">Sunlit rooms, a slow breakfast and a pool that stays open late. Ask our assistant anything about your stay, any hour.</motion.p>
      <motion.div {...item(0.35)} className="flex flex-wrap gap-3 pt-2">
        <Link href="/chat" className={`${cta} bg-primary font-semibold text-primary-foreground hover:brightness-110`}>Ask the assistant<ArrowRight className="size-[18px]" aria-hidden="true" /></Link>
        <Link href="#rooms" className={`${cta} border-[1.5px] border-foreground px-6 font-medium hover:bg-foreground/5`}>See rooms</Link>
      </motion.div>
    </div>
    <motion.div {...item(0.2)} className="relative min-w-0 lg:col-span-7">
      <div className="relative h-[380px] overflow-hidden rounded-t-[160px] rounded-b-3xl bg-muted sm:h-[480px] lg:h-[560px] lg:rounded-t-[200px]">
        <Image src="/assets/lander.avif" alt="Pool terrace with shaded cabanas beside a calm pool" fill priority sizes="(min-width: 1024px) 58vw, 100vw" className="object-cover" />
      </div>
      <div className="absolute bottom-6 left-4 flex flex-col gap-0.5 rounded-2xl bg-card px-5 py-4 text-card-foreground shadow-[0_12px_32px_rgba(11,31,51,0.18)] lg:bottom-10 lg:-left-8">
        <span className="text-xs text-muted-foreground">Pool &amp; spa</span>
        <span className="text-xl font-semibold lg:text-[22px]">Open 7 am – 9 pm</span>
      </div>
    </motion.div>
  </section>;
}
