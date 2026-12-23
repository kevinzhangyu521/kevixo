import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Card } from "@/components/ui/card";

export type ToolFaq = { question: string; answer: string };

export function ToolPageShell({ title, eyebrow, description, example, boundary, steps, faqs, relatedTools, children }: { title: string; eyebrow: string; description: string; example: string; boundary: string; steps: string[]; faqs: ToolFaq[]; relatedTools: {href: string; label: string}[]; children: React.ReactNode }) {
  return (
    <main className="kv-studio min-h-screen bg-background">
      <SiteHeader />
      <section className="border-b border-primary/15 bg-[#10261f] px-4 py-9 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <Link href="/tools" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary">← All free tools</Link>
          <p className="mt-3 kv-eyebrow">{eyebrow}</p>
          <h1 className="kv-page-title mt-3 max-w-4xl text-white">{title}</h1>
          <p className="mt-4 max-w-3xl leading-7 text-slate-300 sm:text-lg">{description}</p>
          <p className="mt-3 text-sm leading-6 text-slate-400">Free, no sign-up required. Built for post-session poker study—not real-time play assistance.</p>
        </div>
      </section>
      <section className="px-4 py-7 sm:px-6 sm:py-10"><div className="mx-auto max-w-6xl">{children}</div></section>
      <section className="kv-paper border-y border-slate-800 px-4 py-9 sm:px-6 sm:py-12">
        <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-3">
          <article className="rounded-xl border border-[#d9d4c5] bg-[#fbf7ef] p-5">
            <h2 className="text-lg font-semibold">How to use it</h2>
            <ol className="mt-3 list-decimal space-y-2 ps-5 text-sm leading-6">{steps.map((step) => <li key={step}>{step}</li>)}</ol>
          </article>
          <article className="rounded-xl border border-[#d9d4c5] bg-[#fbf7ef] p-5">
            <h2 className="text-lg font-semibold">Real calculation example</h2>
            <p className="mt-3 text-sm leading-6">{example}</p>
          </article>
          <article className="rounded-xl border border-[#d9d4c5] bg-[#fbf7ef] p-5">
            <h2 className="text-lg font-semibold">Calculation boundary</h2>
            <p className="mt-3 text-sm leading-6">{boundary}</p>
          </article>
        </div>
      </section>
      <section className="px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-3xl font-semibold tracking-tight text-white">Frequently asked questions</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">{faqs.map((faq) => (
            <Card key={faq.question} className="border-slate-700 bg-panel p-5 shadow-none">
              <h3 className="font-semibold text-white">{faq.question}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{faq.answer}</p>
            </Card>
          ))}</div>
          <p className="mt-6 text-sm leading-6 text-slate-300">Related study tools: {relatedTools.map((tool) => <span key={tool.href}><Link className="font-semibold text-primary underline" href={tool.href}>{tool.label}</Link>{". "}</span>)} Explore all <Link className="font-semibold text-primary underline" href="/tools">free poker tools</Link> or continue with the <Link className="font-semibold text-primary underline" href="/review">free poker hand analyzer</Link>.</p>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}

export function ToolStructuredData({ url, name, description, faqs }: { url: string; name: string; description: string; faqs: ToolFaq[] }) { const data = { "@context": "https://schema.org", "@graph": [{ "@type": "SoftwareApplication", name, url, description, applicationCategory: "EducationalApplication", operatingSystem: "Web", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }, { "@type": "FAQPage", mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })) }] }; return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />; }
