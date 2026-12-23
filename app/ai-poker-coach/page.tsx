import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

const siteUrl = "https://www.kevixo.com";
const pageUrl = `${siteUrl}/ai-poker-coach`;
const title = "AI Poker Coach (Paused) | Free Poker Study Tools | Kevixo";
const description =
  "Kevixo AI coaching is currently paused. Use free browser-based hand replay, equity, pot odds, ranges and outs; new Coach purchases are closed.";

const coachingAreas = [
  {
    "title": "Replay recorded decisions",
    "description": "Review a completed supported hand street by street in your browser."
  },
  {
    "title": "Check pot odds and equity",
    "description": "Compare mathematical facts under explicit hand or range assumptions."
  },
  {
    "title": "Explore What-If scenarios",
    "description": "Change assumptions and compare hypothetical outcomes without a solver verdict."
  },
  {
    "title": "Build a study routine",
    "description": "Use guides, demo examples and available study features. Live AI reports are paused."
  }
];

const howItWorks = [
  {
    "title": "Review",
    "description": "Paste a supported text history or enter a hand manually, then use free Local Analysis."
  },
  {
    "title": "Save Lesson",
    "description": "Write a study takeaway. Signed-in users can revisit existing saved reviews."
  },
  {
    "title": "Identify Leaks",
    "description": "Review recurring themes in existing saved reviews with Leak Tracker; live AI does not create new coaching reports."
  },
  {
    "title": "Progress, Daily, and Training",
    "description": "Use available signed-in progress and practice features to build a regular study habit."
  }
];

const studyComparison = [
  {
    "traditional": "Traditional study often depends on manual review, notes and memory.",
    "assisted": "Local replay makes recorded actions, pot development and decision-time math easier to inspect."
  },
  {
    "traditional": "Pattern recognition is harder when hands are reviewed in different places.",
    "assisted": "Use consistent notes and existing review history to track themes without a new AI report."
  },
  {
    "traditional": "Feedback can be inconsistent when relying on scattered advice.",
    "assisted": "Explicit equity and pot-odds assumptions help make your own review more reproducible."
  }
];

const audienceCards = [
  {
    "title": "Beginners learning fundamentals",
    "description": "Explore how position, stacks, board and recorded actions affect a hand."
  },
  {
    "title": "Players reviewing sessions",
    "description": "Replay a completed hand and record one useful takeaway yourself."
  },
  {
    "title": "Players building study habits",
    "description": "Connect review, explicit assumptions and available practice tools."
  }
];

const faqs = [
  {
    "question": "Can I use Kevixo AI coaching today?",
    "answer": "No. Live AI coaching is currently paused and new Coach purchases are closed. Free Local Analysis and five browser poker tools are available without signing in."
  },
  {
    "question": "What is an AI poker coach?",
    "answer": "It is a tool that can give explanatory feedback from completed hands. This page describes the concept; Kevixo is not generating live AI reports."
  },
  {
    "question": "What can I use instead of AI coaching?",
    "answer": "Free visual hand replay, equity, pot odds, ranges, outs and What-If scenarios help study facts and explicit assumptions. They do not provide optimal strategies."
  },
  {
    "question": "Does Kevixo guarantee poker results?",
    "answer": "No. It offers educational post-session review tools, not a solver, betting service or guaranteed outcome."
  }
];

const internalLinks = [
  {
    href: "/blog/ai-poker-coach",
    title: "AI Poker Coach Guide",
    description: "Learn how AI coaching supports poker study and decision review.",
  },
  {
    href: "/blog/poker-analyzer",
    title: "Poker Analyzer Guide",
    description: "Understand how AI review tools analyze completed hands.",
  },
  {
    href: "/blog/poker-hand-analysis-framework",
    title: "Poker Hand Analysis Framework",
    description: "Use a step-by-step process for reviewing decisions.",
  },
  {
    href: "/poker-hand-analyzer",
    title: "Poker Hand Analyzer",
    description: "Explore Kevixo's free local hand analyzer.",
  },
];

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  alternates: {
    canonical: pageUrl,
  },
  openGraph: {
    title,
    description,
    url: pageUrl,
    siteName: "Kevixo",
    type: "website",
    images: [
      {
        url: "/brand/og-image.png",
        width: 1200,
        height: 630,
        alt: "Kevixo AI poker coach",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/brand/og-image.png"],
  },
};

export default function AiPokerCoachPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: title,
        description,
        isPartOf: {
          "@id": `${siteUrl}/#website`,
        },
        about: {
          "@type": "SoftwareApplication",
          name: "Kevixo",
          applicationCategory: "Poker training software",
          operatingSystem: "Web",
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
  };

  return (
    <main className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader ctaLabel="Analyze My Hand" ctaHref="/review" />

      <section className="mx-auto grid w-full max-w-6xl gap-10 px-5 pb-16 pt-10 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:items-center md:pb-20 md:pt-16">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            AI Poker Coach
          </p>
          <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.04] tracking-tight text-slate-50 md:text-6xl">
            AI Poker Coach (Paused): Study With Free Tools
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-300">
            Study recorded hands with free replay and mathematical analysis while live AI coaching is paused. Local Analysis does not generate a new AI report.
          </p>
          <p className="mt-5 rounded-xl border border-[#c3af79]/25 bg-surface px-4 py-3 text-sm leading-6 text-slate-300">Live AI coaching is currently paused. Free Local Analysis is still available.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button asChild className="min-h-13 min-w-52 shadow-sm">
              <Link href="/review">Analyze My Hand</Link>
            </Button>
            <Link href="/blog" className="text-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2">
              Explore Poker Guides
            </Link>
          </div>
        </div>

        <Card className="border-[#c3af79]/25 bg-surface/86 p-5 shadow-[0_12px_36px_rgba(5,18,12,0.25)] md:p-6">
          <CardTitle>What you can use now</CardTitle>
          <div className="mt-5 grid gap-3">
            {coachingAreas.map((area) => (
              <div
                key={area.title}
                className="rounded-xl border border-slate-800 bg-slate-950/62 px-4 py-3"
              >
                <p className="text-sm font-semibold text-slate-50">{area.title}</p>
                <p className="mt-1 text-sm leading-6 text-slate-500">{area.description}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 border-t border-slate-800 py-10 md:py-14">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Coaching Flow
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-slate-50 md:text-5xl">
            How the Study Workflow Works
          </h2>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {howItWorks.map((step, index) => (
            <Card key={step.title} className="p-5 md:p-6">
              <span className="text-sm font-semibold text-primary">Step {index + 1}</span>
              <CardTitle className="mt-3">{step.title}</CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-400">{step.description}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 border-t border-slate-800 py-10 md:py-14">
        <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr] lg:items-start">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              Access and Pricing
            </p>
            <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-slate-50 md:text-5xl">
              Free tools available; live AI and new Coach purchases paused.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-400">
              Free browser analysis requires no sign-in or AI credit. AI coaching is currently paused for every plan. New Coach purchases are closed; existing subscribers can manage billing through the Paddle Customer Portal.
            </p>
            <Link
              href="/pricing"
              className="mt-5 inline-flex text-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2"
            >
              Compare Free and Coach pricing
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <CardTitle>Guest</CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Use free Local Analysis and browser tools without signing up. No live AI analysis is available today.
              </p>
            </Card>
            <Card className="p-5">
              <CardTitle>Free</CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Use signed-in study features and existing saved reviews. The historical allowance of 10 successful AI analyses per UTC month is not currently available.
              </p>
            </Card>
            <Card className="p-5">
              <CardTitle>Coach</CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                $9.99/month listed price. New Coach purchases are closed and live AI is paused; the historical no-monthly-quota allowance is not active.
              </p>
            </Card>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-14 md:grid-cols-[0.9fr_1.1fr] md:py-20">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Study Process
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-slate-50 md:text-5xl">
            AI Poker Coach vs Traditional Study
          </h2>
        </div>
        <div className="space-y-5 text-base leading-8 text-slate-300">
          <p>
            Traditional poker study is valuable, but it can become scattered. A player may
            review one hand manually, save another in a notes app, ask about a third hand
            in a chat, and forget the pattern connecting all three. That makes it harder to
            turn review into a consistent learning process.
          </p>
          <p>
            Kevixo makes recorded hands easier to inspect with Local Analysis, replay, equity and pot odds. Use facts to write a study note yourself; AI-generated reports are paused.
          </p>
          <p>
            To understand how this fits into broader hand analysis, read the{" "}
            <Link href="/blog/poker-hand-analysis-framework" className="text-primary underline underline-offset-4 hover:decoration-2">
              poker hand analysis framework
            </Link>{" "}
            and the{" "}
            <Link href="/blog/poker-analyzer" className="text-primary underline underline-offset-4 hover:decoration-2">
              poker analyzer guide
            </Link>
            .
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 border-t border-slate-800 py-10 md:py-14">
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-5 md:p-6">
            <CardTitle>Traditional study</CardTitle>
            <ul className="mt-5 space-y-4 text-sm leading-6 text-slate-400">
              {studyComparison.map((item) => (
                <li key={item.traditional}>{item.traditional}</li>
              ))}
            </ul>
          </Card>
          <Card className="p-5 md:p-6">
            <CardTitle>Free local study</CardTitle>
            <ul className="mt-5 space-y-4 text-sm leading-6 text-slate-400">
              {studyComparison.map((item) => (
                <li key={item.assisted}>{item.assisted}</li>
              ))}
            </ul>
          </Card>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 border-t border-slate-800 py-10 md:py-14">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Players
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-slate-50 md:text-5xl">
            Who Is Kevixo For?
          </h2>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {audienceCards.map((audience) => (
            <Card key={audience.title} className="p-5 md:p-6">
              <CardTitle>{audience.title}</CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-400">{audience.description}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-14 md:grid-cols-[0.9fr_1.1fr] md:py-20">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Study Guides
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-slate-50 md:text-5xl">
            Continue learning with Kevixo.
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {internalLinks.map((item) => (
            <Link key={item.href} href={item.href} className="group">
              <Card className="h-full p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/35 group-hover:shadow-[0_0_34px_rgba(59,201,255,0.1)] md:p-6">
                <CardTitle>{item.title}</CardTitle>
                <p className="mt-3 text-sm leading-6 text-slate-400">{item.description}</p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 border-t border-slate-800 py-10 md:py-14">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            FAQ
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-slate-50 md:text-5xl">
            Questions about AI poker coaching.
          </h2>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {faqs.map((faq) => (
            <Card key={faq.question} className="p-5 md:p-6">
              <CardTitle>{faq.question}</CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-400">{faq.answer}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 pb-20 pt-10 md:pb-28">
        <Card className="border-primary/20 bg-slate-950/58 p-6 md:p-8">
          <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <CardTitle>Review one hand with Kevixo.</CardTitle>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                Paste a supported history and replay recorded decisions with free Local Analysis. AI coaching is currently paused.
              </p>
            </div>
            <Button asChild className="min-h-12 whitespace-nowrap">
              <Link href="/review">Analyze My Hand</Link>
            </Button>
          </div>
        </Card>
      </section>
      <SiteFooter />
    </main>
  );
}
