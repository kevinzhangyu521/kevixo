import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Card } from "@/components/ui/card";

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
export default function ToolsPage() { return <main className="min-h-screen bg-background"><SiteHeader /><section className="px-5 py-16 sm:px-6 sm:py-24"><div className="mx-auto max-w-7xl"><p className="text-sm font-semibold uppercase tracking-[.18em] text-primary">Free Poker Study Tools</p><h1 className="mt-4 text-4xl font-black text-white sm:text-6xl">Replay. Calculate. Study.</h1><p className="mt-5 max-w-3xl text-lg leading-8 text-slate-300">Five real, interactive poker tools powered by Kevixo’s browser-based replay and mathematics engine. No sign-up, AI request, or paid API is required.</p><div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">{tools.map(([name, href, copy]) => <Card key={href} className="flex flex-col"><h2 className="text-xl font-bold text-white">{name}</h2><p className="mt-3 flex-1 text-sm leading-6 text-slate-300">{copy}</p><Link href={href} className="mt-6 font-semibold text-primary hover:text-sky-300">Open free tool →</Link></Card>)}</div></div></section><SiteFooter /></main>; }
