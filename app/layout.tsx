import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { AnalyticsScripts } from "@/components/google-analytics";
import "./globals.css";
import "./studio-theme.css";
import { StudioThemeBoundary } from "@/components/studio-theme-boundary";

const siteUrl = "https://www.kevixo.com";
const siteName = "Kevixo";
const title = "Kevixo - Poker Hand Review, Replay & Equity Tools";
const description =
  "Study Texas Hold’em hands with free visual replay, equity calculations, and What-If scenarios. AI coaching is currently paused.";
const structuredDescription = "Kevixo helps poker players study Texas Hold’em hands with visual replay, equity, and What-If scenarios.";
const ogImage = `${siteUrl}/brand/kevixo-icon-512.png`;

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: siteName,
      url: siteUrl,
      logo: `${siteUrl}/brand/kevixo-icon-512.png`,
      description: structuredDescription,
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: siteName,
      url: siteUrl,
      description: structuredDescription,
      publisher: {
        "@id": `${siteUrl}/#organization`,
      },
    },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#020617",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  alternates: {
    canonical: siteUrl,
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.webmanifest",
  applicationName: siteName,
  appleWebApp: {
    title: siteName,
    capable: true,
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title,
    description,
    url: siteUrl,
    siteName,
    type: "website",
    images: [
      {
        url: ogImage,
        width: 512,
        height: 512,
        alt: "Kevixo logo",
      },
    ],
  },
  twitter: {
    card: "summary",
    title,
    description,
    images: [ogImage],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {process.env.VERCEL_ENV !== "preview" && (
          <Suspense fallback={null}>
            <AnalyticsScripts />
          </Suspense>
        )}
        <StudioThemeBoundary>{children}</StudioThemeBoundary>
      </body>
    </html>
  );
}
