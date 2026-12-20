import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import styles from "../blog/editorial.module.css";

const siteUrl = "https://www.kevixo.com";

export const metadata: Metadata = {
  title: "Refund Policy | Kevixo",
  description: "Kevixo refund policy for digital software and service access.",
  alternates: {
    canonical: `${siteUrl}/refund-policy`,
  },
};

export default function RefundPolicyPage() {
  return (
    <main className="min-h-screen bg-background">
      <SiteHeader />
      <div className={styles.editorial}>
      <section className="mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6 md:pb-24 md:pt-16">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#3f6553]">
          Refund Policy
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-slate-50 md:text-6xl">
          Refund Policy
        </h1>
        <article className="mt-8 rounded-2xl border border-[#d7cfbd] bg-[#fffcf3] p-5 sm:p-8">
          <h2 className="font-serif text-2xl font-semibold text-slate-100">Refunds for digital services</h2>
          <div className="mt-4 space-y-5 text-base leading-8 text-slate-400">
            <p>
              Kevixo sells access to digital software and services for poker hand review
              and coaching.
            </p>
            <p>
              For purchases processed through Paddle, Paddle is the Merchant of Record.
              Refund requests are handled subject to Paddle&apos;s applicable checkout and
              refund terms and applicable consumer law.
            </p>
            <p>Nothing in this policy limits statutory consumer rights.</p>
            <p>
              For questions about a Paddle billing charge or refund request, contact{" "}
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
