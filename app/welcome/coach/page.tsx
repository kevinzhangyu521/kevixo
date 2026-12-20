import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

export default function CoachWelcomePage() {
  return (
    <main className="min-h-screen bg-background">
      <SiteHeader ctaLabel="Profile" ctaHref="/profile" />

      <section className="mx-auto flex w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6 md:pb-24 md:pt-20">
        <Card className="w-full rounded-2xl border-primary/30 bg-slate-950 p-5 text-center sm:p-7 md:p-10">
          <CardTitle>Kevixo Coach</CardTitle>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl lg:text-5xl">
            Welcome to Kevixo Coach.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-300 md:text-lg">
            Your payment is being securely confirmed. Your Coach status will appear in your account
            as soon as Paddle confirms the subscription.
          </p>
          <div className="mt-8">
            <Button asChild>
              <Link href="/account">View Account</Link>
            </Button>
          </div>
        </Card>
      </section>
    </main>
  );
}
