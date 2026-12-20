import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import styles from "../blog/editorial.module.css";

const siteUrl = "https://www.kevixo.com";

export const metadata: Metadata = {
  title: "Privacy | Kevixo",
  description: "Kevixo privacy overview for AI poker hand review users.",
  alternates: {
    canonical: `${siteUrl}/privacy`,
  },
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-background">
      <SiteHeader />
      <div className={styles.editorial}>
      <section className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6 md:pb-24 md:pt-16">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#3f6553]">
          Privacy
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-slate-50 md:text-6xl">
          Kevixo Privacy
        </h1>
        <article className="mt-8 rounded-2xl border border-[#d7cfbd] bg-[#fffcf3] p-5 sm:p-8">
          <h2 className="font-serif text-2xl font-semibold text-slate-100">Simple product privacy</h2>
          <div className="mt-4 space-y-5 text-base leading-8 text-slate-400">
            <p>
              Kevixo is built as a lightweight AI poker hand review tool. You can use
              the core review experience without an account, and you can create an
              account when you want your reviews, progress, and future subscription
              connected to one identity.
            </p>
            <p>
              Submitted hand histories and feedback may be stored so Kevixo can show
              review results, improve product quality, and help the founder understand
              user issues. Do not paste sensitive personal information into a hand
              history.
            </p>
            <p>
              Feedback may include optional email if you choose to provide it. If you
              want to ask about data or product feedback, contact{" "}
              <a className="text-primary underline underline-offset-4" href="mailto:support@kevixo.com">
                support@kevixo.com
              </a>
              .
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
