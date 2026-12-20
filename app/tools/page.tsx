import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

const url = "https://www.kevixo.com/tools";
const title = "Free Poker Tools | Equity, Pot Odds, Ranges & Replay | Kevixo";
const description = "Use free browser-based poker study tools for equity, pot odds, ranges, hand replay, and turn-to-river improvement analysis.";
export const metadata: Metadata = { title, description, alternates: { canonical: url }, openGraph: { title, description, url, siteName: "Kevixo", type: "website", images: [{ url: "https://www.kevixo.com/brand/og-image.png", width: 1200, height: 630, alt: "Kevixo free poker tools" }] } };
const tools = [
  ["Poker Equity Calculator", "/poker-equity-calculator", "Calculate Win, Tie, Lose, and Equity against a known hand or an editable opponent range."],
  ["Poker Pot Odds Calculator", "/poker-pot-odds-calculator", "Compare the price of a call with an optional equity assumption."],
  ["Poker Range Calculator", "/poker-range-calculator", "Build a 169-cell range and see selected, blocked, and effective combinations."],
  ["Poker Hand Replayer", "/poker-hand-replayer", "Paste a completed hand history and replay every recorded action locally."],
  ["Poker Outs Calculator", "/poker-outs-calculator", "Explore every possible river after the turn without calling every improvement a clean out."],
];
export default function ToolsPage() {
  return (
    <main className="kv-studio min-h-screen bg-background">
      <SiteHeader />
      <section className="border-b border-primary/15 bg-[#10261f] px-4 py-12 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="kv-eyebrow">Free Poker Study Tools</p>
          <h1 className="kv-page-title mt-4 text-white">Replay. Calculate. Study.</h1>
          <p className="mt-4 max-w-2xl leading-7 text-slate-300 sm:text-lg">Five real, interactive poker tools powered by Kevixo’s browser-based replay and mathematics engine. No sign-up, AI request, or paid API is required.</p>
        </div>
      </section>
      <section aria-label="Study tools" className="mx-auto grid max-w-6xl gap-4 px-4 py-8 sm:grid-cols-2 sm:px-6 sm:py-12 lg:grid-cols-3">
        {tools.map(([name, href, copy], index) => (
          <Link key={href} href={href} className="group flex min-w-0 flex-col rounded-xl border border-slate-700 bg-panel px-5 py-5 transition-colors hover:border-primary/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <span aria-hidden="true" className="text-xs font-medium tabular-nums tracking-[.16em] text-primary">{String(index + 1).padStart(2, "0")}</span>
            <h2 className="mt-3 text-lg font-semibold leading-snug text-white">{name}</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-slate-300">{copy}</p>
            <span className="mt-5 text-sm font-semibold text-primary group-hover:underline">Open free tool <span aria-hidden="true">→</span></span>
          </Link>
        ))}
      </section>
      <SiteFooter />
    </main>
  );
}
