import Link from "next/link";
import { ProductHuntBadge } from "@/components/product-hunt-badge";
import { isProductHuntBadgeVisible } from "@/lib/product-hunt";

const productLinks = [
  { label: "Analyzer", href: "/review" },
  { label: "Pricing", href: "/pricing" },
  { label: "Poker Hand Analyzer", href: "/poker-hand-analyzer" },
  { label: "AI Poker Coach", href: "/ai-poker-coach" },
];

const pokerToolLinks = [
  { label: "Free Poker Tools", href: "/tools" },
  { label: "Equity Calculator", href: "/poker-equity-calculator" },
  { label: "Pot Odds Calculator", href: "/poker-pot-odds-calculator" },
  { label: "Range Calculator", href: "/poker-range-calculator" },
  { label: "Hand Replayer", href: "/poker-hand-replayer" },
  { label: "Outs Calculator", href: "/poker-outs-calculator" },
  { label: "Poker Review Tool", href: "/poker-review-tool" },
  { label: "Hand History Review", href: "/hand-history-review" },
  { label: "GTO Poker Coach", href: "/gto-poker-coach" },
  { label: "Poker Leak Finder", href: "/poker-leak-finder" },
];

const resourceLinks = [
  { label: "Blog", href: "/blog" },
  { label: "Hand Review Guide", href: "/blog/how-to-review-poker-hands" },
  { label: "Hand History Guide", href: "/blog/poker-hand-history-guide" },
  { label: "AI Poker Coach Guide", href: "/blog/ai-poker-coach" },
  { label: "Poker Analysis Framework", href: "/blog/poker-hand-analysis-framework" },
];

const companyLinks = [
  { label: "About", href: "/about" },
  { label: "Contact", href: "mailto:support@kevixo.com" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Refund Policy", href: "/refund-policy" },
];

export function SiteFooter() {
  const showProductHuntBadge = isProductHuntBadgeVisible();

  return (
    <footer className="border-t border-slate-800/80 bg-slate-950/35 px-5 py-10 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-7xl">
        <div className="grid items-start gap-10 xl:grid-cols-[minmax(220px,1.25fr)_minmax(0,3.75fr)] xl:gap-12">
          <div className="max-w-sm">
            <p className="text-base font-semibold text-slate-100">Kevixo</p>
            <p className="mt-3 max-w-xs text-sm leading-6 text-slate-300">
              Every Hand Makes You Better. Review decisions, study hands, and build better
              poker learning habits.
            </p>
            {showProductHuntBadge ? <ProductHuntBadge /> : null}
          </div>

          <nav
            className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-10 min-[360px]:grid-cols-2 lg:grid-cols-4"
            aria-label="Footer navigation"
          >
            <FooterLinkGroup title="Product" links={productLinks} />
            <FooterLinkGroup title="Poker Tools" links={pokerToolLinks} />
            <FooterLinkGroup title="Resources" links={resourceLinks} />
            <FooterLinkGroup title="Company & Legal" links={companyLinks} />
          </nav>
        </div>

        <div className="mt-10 border-t border-slate-800/80 pt-6">
          <p className="text-sm leading-6 text-slate-400">
            © 2026 Kevixo. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterLinkGroup({
  links,
  title,
}: {
  links: Array<{ label: string; href: string }>;
  title: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
        {title}
      </p>
      <div className="mt-3 grid gap-1">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="inline-flex min-h-11 items-center py-2 text-sm font-medium leading-5 text-slate-300 transition-colors hover:text-white focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
