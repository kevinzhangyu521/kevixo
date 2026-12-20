import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import styles from "../blog/editorial.module.css";

const siteUrl = "https://www.kevixo.com";

export const metadata: Metadata = {
  title: "Terms | Kevixo",
  description: "Kevixo terms overview for AI poker hand review users.",
  alternates: {
    canonical: `${siteUrl}/terms`,
  },
};

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-background">
      <SiteHeader />
      <div className={styles.editorial}>
      <section className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6 md:pb-24 md:pt-16">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#3f6553]">
          Terms
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-slate-50 md:text-6xl">
          Kevixo Terms
        </h1>
        <article className="mt-8 rounded-2xl border border-[#d7cfbd] bg-[#fffcf3] p-5 sm:p-8">
          <h2 className="font-serif text-2xl font-semibold text-slate-100">Use Kevixo as a coaching aid</h2>
          <div className="mt-4 space-y-5 text-base leading-8 text-slate-400">
            <p>
              Kevixo provides AI-generated poker coaching for educational purposes.
              It is not a guarantee of outcomes, a betting platform, or a replacement
              for your own judgment during study or gameplay.
            </p>
            <p>
              Kevixo is operated by Wuhan Yaxin Education Consulting Co., Ltd.
            </p>
            <p>
              Poker decisions depend on incomplete information, player tendencies,
              stack depth, and hand history quality. Kevixo works best when you provide
              complete and accurate hand details.
            </p>
            <p>
              For purchases processed through Paddle, Paddle acts as the Merchant of Record
              and handles the payment transaction.
            </p>
            <p>
              By using Kevixo, you agree to use the product responsibly and understand
              that review outputs are coaching guidance, not financial advice.
            </p>
          </div>
        </article>
        <Link href="/" className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">
          Back to Kevixo
        </Link>
      </section>
      </div>
      <SiteFooter />
    </main>
  );
}
