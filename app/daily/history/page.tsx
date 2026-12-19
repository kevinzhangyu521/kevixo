"use client";

import Link from "next/link";
import styles from "@/app/daily/training-surface.module.css";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { Card, CardTitle } from "@/components/ui/card";
import { getAuthHeaders } from "@/lib/auth-client";

type Attempt = { id: string; challengeDate: string; selectedOptionId: string; completedAt: string; challenge: { title: string; options: Array<{ id: string; label: string }>; bestOptionId: string; explanation: string } };

export default function DailyHistoryPage() {
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => { void (async () => { try { const response = await fetch("/api/daily-challenge", { headers: await getAuthHeaders() }); const payload = await response.json() as { ok: boolean; attempts?: Attempt[]; error?: string }; if (!response.ok || !payload.ok) throw new Error(payload.error); setAttempts(payload.attempts ?? []); } catch (error) { setMessage(error instanceof Error ? error.message : "Your practice history could not be loaded."); } })(); }, []);
  return (
    <main className="min-h-screen bg-background">
      <SiteHeader ctaLabel="Analyze Free" ctaHref="/review" />
      <section className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6 md:pt-10">
        <header className={`${styles.heading} flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between`}>
          <div>
            <p className={styles.eyebrow}>Daily Challenge</p>
            <h1 className="mt-2 font-semibold tracking-tight">Practice history</h1>
            <p className="mt-3 text-sm">Revisit your saved decisions and coaching notes.</p>
          </div>
          <Button asChild variant="secondary"><Link href="/daily">Today&apos;s challenge</Link></Button>
        </header>
        {!attempts && !message ? (
          <p role="status" className="mt-5 text-sm text-slate-400">Loading your practice history…</p>
        ) : null}
        {message ? (
          <Card className="mt-5 p-5 text-slate-300">
            <p>{message} <Link className="text-primary underline underline-offset-4" href="/login">Sign in</Link> to view account history.</p>
          </Card>
        ) : null}
        {attempts?.length === 0 ? (
          <Card className="mt-5 p-5 text-slate-300">
            <CardTitle>No saved practice yet</CardTitle>
            <p className="mt-2 text-sm">Complete today&apos;s challenge to start building your history.</p>
          </Card>
        ) : null}
        <div className="mt-5 grid gap-4">
          {attempts?.map((attempt) => {
            const selected = attempt.challenge.options.find((option) => option.id === attempt.selectedOptionId)?.label ?? "Your answer";
            const best = attempt.challenge.options.find((option) => option.id === attempt.challenge.bestOptionId)?.label ?? "Recommended action";
            return (
              <Card key={attempt.id} className="min-w-0 p-4 sm:p-6">
                <p className={styles.sectionLabel}>{attempt.challengeDate}</p>
                <CardTitle className="mt-2">{attempt.challenge.title}</CardTitle>
                <p className="mt-2 text-xs text-slate-400">
                  Completed <time dateTime={attempt.completedAt}>{new Date(attempt.completedAt).toLocaleString("en")}</time>
                </p>
                <dl className="mt-4 grid min-w-0 gap-3 rounded-xl border border-slate-800 bg-slate-950/48 p-3 text-sm sm:grid-cols-2">
                  <div className="min-w-0"><dt className="text-slate-400">Your choice</dt><dd className="mt-1 break-words text-slate-100">{selected}</dd></div>
                  <div className="min-w-0"><dt className="text-slate-400">Recommended action</dt><dd className="mt-1 break-words text-slate-100">{best}</dd></div>
                </dl>
                <p className="mt-4 text-sm leading-6 text-slate-300">{attempt.challenge.explanation}</p>
              </Card>
            );
          })}
        </div>
      </section>
    </main>
  );
}
