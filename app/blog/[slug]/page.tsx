import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import {
  blogArticles,
  getBlogArticle,
  getBlogArticleUrl,
  getCoreStudyArticles,
  getRelatedBlogArticles,
  getRelatedProductLinks,
} from "@/lib/blog";
import type { BlogArticleCta, BlogArticleSection } from "@/lib/blog";
import { ArticleCover } from "../article-cover";
import styles from "../editorial.module.css";

type BlogArticlePageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export function generateStaticParams() {
  return blogArticles.map((article) => ({
    slug: article.slug,
  }));
}

export async function generateMetadata({ params }: BlogArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getBlogArticle(slug);

  if (!article) {
    return {};
  }

  const url = getBlogArticleUrl(article.slug);

  return {
    title: `${article.title} | Kevixo`,
    description: article.description,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: article.title,
      description: article.description,
      url,
      siteName: "Kevixo",
      type: "article",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      images: [
        {
          url: "https://www.kevixo.com/brand/og-image.png",
          width: 1200,
          height: 630,
          alt: article.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.description,
      images: ["https://www.kevixo.com/brand/og-image.png"],
    },
  };
}

export default async function BlogArticlePage({ params }: BlogArticlePageProps) {
  const { slug } = await params;
  const article = getBlogArticle(slug);

  if (!article) {
    notFound();
  }

  const url = getBlogArticleUrl(article.slug);
  const relatedArticles = getRelatedBlogArticles(article.slug);
  const relatedProductLinks = getRelatedProductLinks(article.slug);
  const coreStudyArticles = getCoreStudyArticles();
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    image: "https://www.kevixo.com/brand/og-image.png",
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: {
      "@type": "Organization",
      name: "Kevixo",
      url: "https://www.kevixo.com",
    },
    publisher: {
      "@type": "Organization",
      name: "Kevixo",
      logo: {
        "@type": "ImageObject",
        url: "https://www.kevixo.com/brand/kevixo-icon-512.png",
      },
    },
    mainEntityOfPage: url,
  };
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://www.kevixo.com/",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: "https://www.kevixo.com/blog",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: article.title,
        item: url,
      },
    ],
  };

  return (
    <main className="min-h-screen bg-background">
      <SiteHeader />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <div className={styles.editorial}>
      <article className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 md:pb-24 md:pt-14">
        <header className="max-w-4xl">
          <Link href="/blog" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4 hover:decoration-2">
            ← Back to Blog
          </Link>
          <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-primary">
              {article.category}
            </span>
            <span className="text-slate-500">{article.readingTime}</span>
          </div>
          <h1 className="mt-5 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-slate-50 md:text-6xl">
            {article.title}
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-300">{article.description}</p>
        </header>

        <div className={`mt-8 grid items-start gap-8 ${article.sections?.length ? "lg:grid-cols-[minmax(0,45rem)_minmax(12rem,1fr)]" : "max-w-[45rem]"}`}>
        <div className="min-w-0 space-y-8 text-base leading-8 text-slate-300">
          <div className="overflow-hidden rounded-2xl border border-[#d7cfbd]"><ArticleCover slug={article.slug} hero /></div>
          {article.sections?.length ? (
            <details className="rounded-xl border border-[#d7cfbd] bg-[#fffcf3] p-4 lg:hidden">
              <summary className="cursor-pointer py-2 font-semibold">On this page</summary>
              <SectionLinks sections={article.sections} />
            </details>
          ) : null}
          {article.sections ? (
            article.sections.map((section, index) => (
              <section key={section.heading} id={sectionId(index)} className="scroll-mt-24 border-t border-[#ddd4c0] pt-6 space-y-4">
                <h2 className="font-serif text-2xl font-semibold tracking-tight text-slate-100 md:text-3xl">
                  {section.heading}
                </h2>
                {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {section.items ? (
                  <ul className="list-disc space-y-3 pl-5 marker:text-primary">
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ))
          ) : (
            <>
              {article.paragraphs.slice(0, 5).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}

              <ArticleCta />

              {article.paragraphs.slice(5).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </>
          )}

          <CoreStudyPath articles={coreStudyArticles} />
          <RelatedKevixoTools links={relatedProductLinks} />
          <RelatedArticles articles={relatedArticles} />

        {article.sections ? (
          <div className="mt-10">
            <ArticleCta cta={article.cta} />
          </div>
        ) : (
          <div className="mt-10"><ArticleCta /></div>
        )}
        </div>
        {article.sections?.length ? (
          <aside className="hidden rounded-2xl border border-[#d7cfbd] bg-[#fffcf3] p-5 lg:sticky lg:top-24 lg:block">
            <p className="font-semibold text-slate-100">On this page</p>
            <SectionLinks sections={article.sections} />
          </aside>
        ) : null}
        </div>
      </article>
      </div>
      <SiteFooter />
    </main>
  );
}

const sectionId = (index: number) => `article-section-${index + 1}`;

function SectionLinks({ sections }: { sections: BlogArticleSection[] }) {
  return (
    <nav aria-label="On this page">
      <ol className="mt-2 space-y-1 text-sm leading-5">
        {sections.map((section, index) => (
          <li key={section.heading}>
            <a className="block rounded-md px-2 py-2 text-[#325746] hover:bg-[#eceede] hover:underline focus-visible:outline-2 focus-visible:outline-[#245846]" href={`#${sectionId(index)}`}>
              {section.heading}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

type BlogArticleSummary = {
  slug: string;
  title: string;
  description: string;
  category: string;
  readingTime: string;
};

type BlogProductLinkSummary = {
  href: string;
  title: string;
  description: string;
};

function CoreStudyPath({ articles }: { articles: BlogArticleSummary[] }) {
  return (
    <Card className="border-[#d7cfbd] bg-[#fffcf3] p-5 md:p-6">
      <CardTitle>Core study path</CardTitle>
      <p className="mt-3 text-sm leading-6 text-slate-400">
        Build a stronger review routine with Kevixo&apos;s guides to hand review,
        hand history analysis, AI coaching, GTO concepts, and poker hand analysis.
      </p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {articles.map((studyArticle) => (
          <Link
            key={studyArticle.slug}
            href={`/blog/${studyArticle.slug}`}
            className="rounded-xl border border-[#d7cfbd] bg-[#faf6eb] p-4 transition duration-200 hover:border-primary/35 hover:bg-primary/5"
          >
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              {studyArticle.category}
            </span>
            <span className="mt-2 block text-sm font-semibold leading-6 text-slate-100">
              {studyArticle.title}
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function RelatedArticles({ articles }: { articles: BlogArticleSummary[] }) {
  return (
    <Card className="border-[#d7cfbd] bg-[#fffcf3] p-5 md:p-6">
      <CardTitle>Related Articles</CardTitle>
      <p className="mt-3 text-sm leading-6 text-slate-400">
        Keep studying with guides that connect this topic to hand review, decision
        analysis, and better poker study habits.
      </p>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {articles.map((relatedArticle) => (
          <Link key={relatedArticle.slug} href={`/blog/${relatedArticle.slug}`} className="group">
            <div className="h-full rounded-xl border border-[#d7cfbd] bg-[#faf6eb] p-4 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/35 group-hover:bg-primary/5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-primary">
                  {relatedArticle.category}
                </span>
                <span className="text-slate-500">{relatedArticle.readingTime}</span>
              </div>
              <h2 className="mt-4 text-base font-semibold leading-6 text-slate-100">
                {relatedArticle.title}
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-400">
                {relatedArticle.description}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function RelatedKevixoTools({ links }: { links: BlogProductLinkSummary[] }) {
  if (links.length === 0) {
    return null;
  }

  return (
    <Card className="border-[#d7cfbd] bg-[#fffcf3] p-5 md:p-6">
      <CardTitle>Kevixo tools for this topic</CardTitle>
      <p className="mt-3 text-sm leading-6 text-slate-400">
        Continue from the guide into a focused review workflow when you are ready to
        study your own hand.
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="rounded-xl border border-[#d7cfbd] bg-[#faf6eb] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:bg-primary/5"
          >
            <span className="text-sm font-semibold leading-6 text-slate-100">
              {link.title}
            </span>
            <span className="mt-2 block text-sm leading-6 text-slate-400">
              {link.description}
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function ArticleCta({ cta }: { cta?: BlogArticleCta }) {
  return (
    <Card className="border-[#c3c9ad] bg-[#e8eddb] p-5 md:p-6">
      <CardTitle>{cta?.title ?? "Review one hand while the lesson is fresh"}</CardTitle>
      <p className="mt-3 text-sm leading-6 text-slate-400">
        Live AI coaching is currently paused. Free Local Analysis remains available.
      </p>
      <Button asChild className="mt-5">
        <Link href="/review">Try Local Analysis</Link>
      </Button>
    </Card>
  );
}
