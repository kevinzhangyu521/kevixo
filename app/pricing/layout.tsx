import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";

const siteUrl = "https://www.kevixo.com";
const pageUrl = `${siteUrl}/pricing`;
const title = "Kevixo Pricing | Free Tools, AI Coaching Paused";
const description =
  "Free local poker study tools remain available. AI coaching is currently paused and new Coach purchases are closed. Listed Coach price: $9.99/month.";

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
    images: [{ url: `${siteUrl}/brand/og-image.png`, width: 1200, height: 630 }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [`${siteUrl}/brand/og-image.png`],
  },
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <SiteFooter />
    </>
  );
}
