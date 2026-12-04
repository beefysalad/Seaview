import { AssistantCta } from "@/components/landing/AssistantCta";
import { GlanceBar } from "@/components/landing/GlanceBar";
import { Hero } from "@/components/landing/Hero";
import { Rooms } from "@/components/landing/Rooms";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { SiteNav } from "@/components/landing/SiteNav";

export default function Home() {
  return <main className="mx-auto flex w-full max-w-[1280px] flex-col px-5 sm:px-8">
    <SiteNav />
    <Hero />
    <GlanceBar />
    <Rooms />
    <AssistantCta />
    <SiteFooter />
  </main>;
}
