import type { Metadata } from "next";
import Link from "next/link";
import { AnalyticsLink } from "@/components/analytics-link";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { PokerReplayLab } from "@/components/poker-replay-lab";
import { HomepageAudience } from "@/components/homepage-audience";
import { UnauthenticatedHomepage } from "@/components/unauthenticated-homepage";
import "./homepage-v11.css";
import { demoHands } from "@/lib/demo-hands";
import { blogArticles } from "@/lib/blog";
import { getHomepageStats, supportedPokerSites, type HomepageStats } from "@/lib/homepage-stats";

export const dynamic = "force-dynamic";

const title = "Kevixo - Visual Poker Hand Analyzer & Equity Lab";
const description =
  "Replay Texas Hold’em hands, calculate equity, and try What-If scenarios for free. No signup required for Local Analysis.";
const socialImage = "/brand/kevixo-icon-512.png";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "Kevixo",
    type: "website",
    images: [{ url: socialImage, width: 512, height: 512, alt: "Kevixo logo" }],
  },
  twitter: { card: "summary", title, description, images: [socialImage] },
};

const exampleReview = {
  grade: "B-",
  biggestMistake:
    "Calling a large river bet before naming enough natural bluffs in villain's range.",
  betterDecision:
    "Fold the river unless villain has shown a clear pattern of over-bluffing this line.",
  coachRecommendation:
    "Before calling river, write down value hands, then list at least three believable bluffs. If the bluff list is short, fold with confidence.",
};

const proBenefits = [
  "Try daily practice spots",
  "Use progress and personal training tools with an account",
];

const faqs = [
  {
    question: "What poker sites does Kevixo support?",
    answer:
      "Kevixo is built to recognize common hand history markers from PokerStars, GGPoker, WPT Global, ACR Poker, 888Poker, Winamax, CoinPoker, and unknown generic formats. Complete hand details still produce the best review.",
  },
  {
    question: "Do I need to format my hand history first?",
    answer:
      "No. Paste the raw hand history. Kevixo cleans common line breaks, spacing, card symbols, currency symbols, and stack formatting before review.",
  },
  {
    question: "Is Kevixo a solver?",
    answer:
      "No. Local Analysis replays recorded actions and calculates poker math. It does not recommend an optimal strategy or generate an AI coaching report.",
  },
  {
    question: "Can beginners use Kevixo?",
    answer:
      "Yes. Start with the sample hand and use Replay, Equity Lab, or What-If Lab without learning a solver.",
  },
  {
    question: "Is my review public?",
    answer:
      "Local analyses aren’t saved to your account or shared as public review pages. You can copy a summary if you choose.",
  },
  {
    question: "What is Kevixo Coach?",
    answer:
      "Local Analysis is free and available now for visual replay, equity, ranges, and poker math. AI coaching and new Coach purchases are currently paused. Existing subscribers can continue to manage or cancel billing through the Paddle Customer Portal. When AI coaching is available, the established entitlements remain one free real hand analysis for Guests, 10 successful hand analyses per UTC month for Free, and no monthly product analysis quota for Coach. Kevixo is an educational review tool, not a poker solver.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.answer,
    },
  })),
};

const latestArticles = blogArticles.slice(0, 3);

const learningTools = [
  {
    title: "Poker Hand Analyzer",
    description: "Analyze a hand and understand the key decision behind the result.",
    href: "/poker-hand-analyzer",
  },
  {
    title: "AI Poker Coach Guide",
    description: "Learn about AI coaching. Live AI coaching is currently paused.",
    href: "/ai-poker-coach",
  },
  {
    title: "Poker Review Tool",
    description: "Review uncertain spots and leave with one practical next step.",
    href: "/poker-review-tool",
  },
  {
    title: "Hand History Review",
    description: "Study complete hand histories with clearer context and structure.",
    href: "/hand-history-review",
  },
  {
    title: "GTO Poker Coach Guide",
    description: "Connect range thinking and sizing logic to real hand decisions.",
    href: "/gto-poker-coach",
  },
  {
    title: "Poker Leak Finder",
    description: "Find repeated mistakes and turn them into focused homework.",
    href: "/poker-leak-finder",
  },
];

export default async function LandingPage() {
  const stats = await getHomepageStats();

  return (
    <div className="min-h-screen overflow-x-clip bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <HomepageAudience
        visitor={
          <UnauthenticatedHomepage
            faq={<FaqSection />}
            resources={<><StatsSection stats={stats} /><SupportedSitesSection /><ExampleReviewSection /><KevixoProSection /><LearningToolsSection /></>}
          />
        }
        member={<main className="min-h-screen overflow-hidden bg-background">
          <SiteHeader ctaLabel="Analyze Free" ctaHref="/review" larger />

          <HeroSection />
          <StatsSection stats={stats} />
          <SupportedSitesSection />
          <ExampleReviewSection />
          <FaqSection />
          <KevixoProSection />
          <LearningToolsSection />
          <BlogPreviewSection />
          <SiteFooter />
        </main>}
      />
    </div>
  );
}

function LearningToolsSection() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-7 md:py-14">
      <h2 className="text-2xl font-semibold tracking-tight text-slate-50 md:text-4xl">Poker learning tools</h2>
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-3">
        {learningTools.map((tool) => (
          <Link
            key={tool.href}
            href={tool.href}
            className="group rounded-2xl border border-slate-800 bg-slate-950/42 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:bg-primary/5 hover:shadow-[0_0_34px_rgba(59,201,255,0.1)]"
          >
            <span className="text-sm font-semibold text-slate-100 transition group-hover:text-primary">
              {tool.title}
            </span>
            <span className="mt-2 hidden text-sm leading-6 text-slate-500 md:block">
              {tool.description}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function HeroSection() {
  return (
    <section className="mx-auto grid w-full max-w-6xl gap-5 px-4 pb-6 pt-5 sm:px-5 md:grid-cols-[.8fr_1.2fr] md:items-center md:gap-10 md:py-12">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Visual poker analysis</p>
        <h1 className="mt-2 text-[clamp(2rem,7vw,3.75rem)] font-semibold leading-tight tracking-tight text-slate-50">
          Replay the hand. Study the decision.
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-300 md:text-base">
          See the action, calculate equity, and test what would change. Free, no signup needed.
        </p>
        <Button asChild className="mt-4 min-h-11 px-5">
          <AnalyticsLink href="/review" event="analyze_button_clicked">
            Analyze Free
          </AnalyticsLink>
        </Button>
      </div>
      <PokerReplayLab handHistory={demoHands[0].hand} source="demo" homeDemo />
    </section>
  );
}

function StatsSection({ stats }: { stats: HomepageStats }) {
  const items = [
    { label: "Reviews completed", value: formatStat(stats.reviewsCompleted) },
    { label: "Reviews today", value: formatStat(stats.reviewsToday) },
    {
      label: "Average confidence",
      value: stats.averageConfidence === null ? "Live soon" : `${stats.averageConfidence}%`,
    },
    { label: "Supported platforms", value: stats.supportedPlatforms.toString() },
  ];

  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-5 md:py-10">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {items.map((item) => (
          <Card key={item.label} className="p-3 md:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              {item.label}
            </p>
            <p className="mt-1 text-xl font-semibold tracking-tight text-slate-50 md:text-3xl">{item.value}</p>
          </Card>
        ))}
      </div>
    </section>
  );
}

function SupportedSitesSection() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-7 md:py-14">
      <h2 className="text-2xl font-semibold tracking-tight text-slate-50 md:text-4xl">Supported poker sites</h2>
      <p className="mt-2 text-sm leading-6 text-slate-400">Paste a raw hand history. Kevixo detects the source.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {supportedPokerSites.map((site) => (
          <div
            key={site}
            className="rounded-xl border border-slate-800 bg-slate-950/48 px-3 py-2 text-xs font-semibold text-slate-100 md:text-sm"
          >
            {site}
          </div>
        ))}
      </div>
    </section>
  );
}

function ExampleReviewSection() {
  return (
    <section id="example-review" className="mx-auto w-full max-w-6xl px-5 py-7 md:py-14">
      <details className="rounded-2xl border border-primary/25 bg-slate-950/62 p-4 md:p-6">
        <summary className="cursor-pointer text-sm font-semibold text-slate-100">View a sample AI coaching report</summary>
        <p className="mt-3 text-sm leading-6 text-slate-400">This is an archived example. AI coaching is currently paused.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <ExampleMetric label="Grade" value={exampleReview.grade} />
          <ExampleMetric label="Focus" value="River decision" />
        </div>
        <div className="mt-5 grid gap-4">
          <ExampleBlock label="Biggest Mistake" value={exampleReview.biggestMistake} />
          <ExampleBlock label="Better Decision" value={exampleReview.betterDecision} />
          <ExampleBlock label="Coach Recommendation" value={exampleReview.coachRecommendation} />
        </div>
        <div className="mt-6">
          <Button asChild><Link href="/review">Analyze Your Own Hand</Link></Button>
        </div>
      </details>
    </section>
  );
}

function FaqSection() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-7 md:py-14">
      <h2 className="text-2xl font-semibold tracking-tight text-slate-50 md:text-4xl">Frequently asked questions</h2>
      <div className="mt-4 grid gap-2">
        {faqs.map((faq) => (
          <details
            key={faq.question}
            className="group rounded-xl border border-slate-800 bg-panel/74 p-3 shadow-glow md:p-5"
          >
            <summary className="cursor-pointer list-none text-base font-semibold text-slate-50">
              <span className="flex items-center justify-between gap-4">
                {faq.question}
                <span className="text-primary transition group-open:rotate-45">+</span>
              </span>
            </summary>
            <p className="mt-3 text-sm leading-6 text-slate-400">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function KevixoProSection() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-7 md:py-14">
      <Card className="border-primary/25 bg-primary/5 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">Study with Kevixo</h2>
          <Button asChild><Link href="/pricing">Explore free tools</Link></Button>
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-300">
          {proBenefits.map((benefit) => <li key={benefit}>{benefit}</li>)}
        </ul>
      </Card>
    </section>
  );
}

function BlogPreviewSection() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-7 md:py-14">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-50 md:text-4xl">Latest poker articles</h2>
        <Link href="/blog" className="text-sm font-semibold text-primary hover:text-sky-200">
          View all articles
        </Link>
      </div>
      <div className="mt-4 grid gap-2 md:grid-cols-3">
        {latestArticles.map((article) => (
          <Link key={article.slug} href={`/blog/${article.slug}`} className="group">
            <Card className="h-full p-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/35 group-hover:shadow-[0_0_34px_rgba(59,201,255,0.1)] md:p-6">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-primary">
                  {article.category}
                </span>
                <span className="text-slate-500">{article.readingTime}</span>
              </div>
              <CardTitle className="mt-5 leading-7">{article.title}</CardTitle>
              <p className="mt-3 hidden text-sm leading-6 text-slate-400 md:block">{article.description}</p>
              <p className="mt-2 hidden text-sm font-semibold text-primary md:block">Read article</p>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}

function ExampleMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/48 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-slate-50">{value}</p>
    </div>
  );
}

function ExampleBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/48 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{label}</p>
      <p className="mt-2 text-sm leading-6 text-slate-200">{value}</p>
    </div>
  );
}

function formatStat(value: number | null) {
  return value === null ? "Live soon" : value.toLocaleString();
}
