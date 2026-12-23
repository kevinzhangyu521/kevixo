import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ArticleCover } from "./article-cover";
import { blogArticles } from "@/lib/blog";

const title = "Kevixo Blog | Poker Study Guides, Hand Review & Strategy";
const description =
  "Learn strategy concepts, hand analysis methods and study techniques. AI coaching is currently paused; free Local Analysis is available.";
const siteUrl = "https://www.kevixo.com";
const pageUrl = `${siteUrl}/blog`;

export const metadata: Metadata = {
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
        url: `${siteUrl}/brand/og-image.png`,
        width: 1200,
        height: 630,
        alt: "Kevixo poker coaching articles",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [`${siteUrl}/brand/og-image.png`],
  },
};

export default function BlogPage() {
  return (
    <main className="min-h-screen bg-background">
      <SiteHeader />
      <section className="bg-[#f5f1e6] text-[#142c23]" aria-labelledby="blog-heading">
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
          <header className="max-w-3xl border-b border-[#cec8b7] pb-7 sm:pb-10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#3f6553]">Kevixo Blog</p>
            <h1 id="blog-heading" className="mt-3 font-serif text-4xl font-semibold leading-[1.04] tracking-tight sm:text-6xl">
              Kevixo Poker Learning Blog
            </h1>
            <p className="mt-4 max-w-prose text-base leading-7 text-[#4b594c]">
              Learn poker hand analysis, strategy concepts, and study methods through practical educational guides.
            </p>
            <p className="mt-4 text-sm text-[#515d51]">
              Live AI coaching is currently paused. <Link href="/review" className="font-semibold underline underline-offset-4">Try free Local Analysis</Link>.
            </p>
          </header>
          <div className="mt-7 grid gap-4 sm:grid-cols-6 sm:gap-5">
            {blogArticles.map((article, index) => (
              <Link
                key={article.slug}
                href={`/blog/${article.slug}`}
                className={`group min-w-0 overflow-hidden rounded-2xl border border-[#d7cfbd] bg-[#fffcf3] outline-offset-4 transition hover:border-[#50705a] focus-visible:outline-2 focus-visible:outline-[#245846] ${index === 0 ? "block sm:col-span-3" : index === 1 ? "grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] sm:col-span-3 sm:block" : "grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] sm:col-span-3 sm:block lg:col-span-2"}`}
              >
                <div className="relative min-h-24 overflow-hidden bg-[#13372b] sm:aspect-video sm:min-h-0">
                  {index === 0 ? (
                    <div className="aspect-video"><ArticleCover slug={article.slug} /></div>
                  ) : (
                    <div className="absolute inset-0"><ArticleCover slug={article.slug} /></div>
                  )}
                </div>
                <div className="min-w-0 p-3 sm:p-5">
                  <p className="flex flex-wrap gap-x-2 gap-y-1 text-[0.7rem] font-semibold text-[#496052]">
                    <span>{article.category}</span><span aria-hidden="true">·</span><span>{article.readingTime}</span>
                  </p>
                  <h2 className="mt-2 text-base leading-snug font-semibold tracking-tight group-hover:underline group-hover:underline-offset-4 sm:font-serif sm:text-2xl">
                    {article.title}
                  </h2>
                  <p className={(index === 0 ? "block " : "hidden sm:block ") + "mt-3 text-sm leading-6 text-[#4b594c]"}>{article.description}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
