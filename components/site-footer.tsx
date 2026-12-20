import Link from "next/link";
import { ExternalBrandBadge } from "@/components/external-brand-badge";
import { ProductHuntBadge } from "@/components/product-hunt-badge";
import {
  SAASHUB_BADGE_IMAGE_URL,
  SAASHUB_URL,
} from "@/lib/external-brand-badges";
import { isProductHuntBadgeVisible } from "@/lib/product-hunt";

type FooterLink = { label: string; href: string };

const productLinks = [
  { label: "Analyzer", href: "/review" },
  { label: "Pricing", href: "/pricing" },
  { label: "Poker Hand Analyzer", href: "/poker-hand-analyzer" },
  { label: "Poker Review Tool", href: "/poker-review-tool" },
  { label: "Poker Leak Finder", href: "/poker-leak-finder" },
  { label: "AI Poker Coach (Paused)", href: "/ai-poker-coach" },
];

const pokerToolLinks = [
  { label: "Free Poker Tools", href: "/tools" },
  { label: "Equity Calculator", href: "/poker-equity-calculator" },
  { label: "Pot Odds Calculator", href: "/poker-pot-odds-calculator" },
  { label: "Range Calculator", href: "/poker-range-calculator" },
  { label: "Hand Replayer", href: "/poker-hand-replayer" },
  { label: "Outs Calculator", href: "/poker-outs-calculator" },
];

const resourceLinks = [
  { label: "Blog", href: "/blog" },
  { label: "Hand History Review", href: "/hand-history-review" },
  { label: "GTO Poker Coach Guide", href: "/gto-poker-coach" },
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

const footerLinkClass = "flex min-h-11 items-center rounded-sm py-1.5 text-sm leading-5 text-slate-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 md:pointer-fine:min-h-8";

function isPromotionLink(link: FooterLink) {
  if (!link.label.trim() || !link.href.startsWith("https://")) return false;

  try {
    const url = new URL(link.href);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function SiteFooter({ promotionLinks = [] }: { promotionLinks?: readonly FooterLink[] } = {}) {
  const showProductHuntBadge = isProductHuntBadgeVisible();
  const promotions = promotionLinks.filter(isPromotionLink);

  return (
    <footer className="kv-brand-footer border-t border-slate-800/80 bg-slate-950/35 px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-7xl">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(170px,1fr)_minmax(0,4fr)] lg:gap-8">
          <div className="max-w-sm">
            <p className="text-base font-semibold text-slate-100">Kevixo</p>
            <p className="mt-2 max-w-xs text-sm leading-5 text-slate-300">
              Every Hand Makes You Better. Replay decisions and build better poker study habits.
            </p>
            <div className="mt-5" role="group" aria-label="Featured on">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                Featured on
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 sm:gap-4">
                {showProductHuntBadge ? <ProductHuntBadge /> : null}
                <ExternalBrandBadge
                  href={SAASHUB_URL}
                  src={SAASHUB_BADGE_IMAGE_URL}
                  alt="View Kevixo on SaaSHub"
                  width={150}
                  height={54}
                  imageClassName="h-auto w-[150px] max-w-full"
                />
              </div>
            </div>
            {promotions.length > 0 ? (
              <div role="group" aria-label="Kevixo promotions">
                <ul className="mt-3 grid gap-1">
                  {promotions.map(({ label, href }) => (
                    <li key={href}>
                      <a className={footerLinkClass} href={href} target="_blank" rel="noopener noreferrer">
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <nav
            className="grid min-w-0 grid-cols-2 gap-x-4 gap-y-5 sm:gap-x-6 md:grid-cols-4"
            aria-label="Footer navigation"
          >
            <FooterLinkGroup title="Product" links={productLinks} />
            <FooterLinkGroup title="Poker Tools" links={pokerToolLinks} />
            <FooterLinkGroup title="Resources" links={resourceLinks} />
            <FooterLinkGroup title="Company & Legal" links={companyLinks} />
          </nav>
        </div>

        <div className="mt-5 border-t border-slate-800/80 pt-4">
          <p className="text-sm leading-5 text-slate-400">
            © 2026 Kevixo. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterLinkGroup({ links, title }: { links: readonly FooterLink[]; title: string }) {
  return (
    <div className="min-w-0">
      <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
        {title}
      </h2>
      <ul className="mt-2">
        {links.map(({ label, href }) => (
          <li key={href}>
            <Link href={href} className={footerLinkClass}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
