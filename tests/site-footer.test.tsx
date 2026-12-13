import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SiteFooter } from "../components/site-footer";
import {
  SAASHUB_BADGE_IMAGE_URL,
  SAASHUB_URL,
} from "../lib/external-brand-badges";
import { PRODUCT_HUNT_URL } from "../lib/product-hunt";

const expectedLinks = [
  "/review",
  "/pricing",
  "/poker-hand-analyzer",
  "/ai-poker-coach",
  "/poker-review-tool",
  "/hand-history-review",
  "/gto-poker-coach",
  "/poker-leak-finder",
  "/tools",
  "/poker-equity-calculator",
  "/poker-pot-odds-calculator",
  "/poker-range-calculator",
  "/poker-hand-replayer",
  "/poker-outs-calculator",
  "/blog",
  "/blog/how-to-review-poker-hands",
  "/blog/poker-hand-history-guide",
  "/blog/ai-poker-coach",
  "/blog/poker-hand-analysis-framework",
  "/about",
  "mailto:support@kevixo.com",
  "/privacy",
  "/terms",
  "/refund-policy",
];

function extractLinks(markup: string) {
  return Array.from(markup.matchAll(/href="([^"]+)"/g), (match) => match[1]);
}

function testKeepsEveryExistingFooterLink() {
  const markup = renderToStaticMarkup(<SiteFooter />);
  const navigationMarkup = markup.match(
    /<nav[^>]*aria-label="Footer navigation"[^>]*>([\s\S]*?)<\/nav>/,
  )?.[1];

  assert.deepEqual(
    extractLinks(navigationMarkup ?? "").sort(),
    [...expectedLinks].sort(),
    "Expected the Footer redesign to preserve the complete link set.",
  );
}

function testRendersOfficialFeaturedBadgesBelowBrand() {
  const previousValue = process.env.PRODUCT_HUNT_BADGE_ENABLED;
  const NativeDate = Date;

  try {
    process.env.PRODUCT_HUNT_BADGE_ENABLED = "true";
    globalThis.Date = class extends NativeDate {
      constructor(value?: string | number) {
        super(value ?? "2026-12-09T00:00:00.000Z");
      }
    } as DateConstructor;

    const markup = renderToStaticMarkup(<SiteFooter />);
    assert(markup.includes("Featured on"));
    assert(markup.includes(PRODUCT_HUNT_URL.replaceAll("&", "&amp;")));
    assert(markup.includes(SAASHUB_URL.replaceAll("&", "&amp;")));
    assert(markup.includes(SAASHUB_BADGE_IMAGE_URL.replaceAll("&", "&amp;")));
    assert.match(markup, /aria-label="Featured on"/);
    assert.match(
      markup,
      /<img[^>]*referrerPolicy="no-referrer"/,
      "Official badge image requests must not disclose the current page URL.",
    );
  } finally {
    if (previousValue === undefined) delete process.env.PRODUCT_HUNT_BADGE_ENABLED;
    else process.env.PRODUCT_HUNT_BADGE_ENABLED = previousValue;
    globalThis.Date = NativeDate;
  }
}

function testKeepsProductHuntClickTrackingInsideAClientBoundary() {
  const source = readFileSync("components/product-hunt-badge.tsx", "utf8");
  assert.match(
    source,
    /^"use client";/,
    "The tracked Product Hunt badge must remain a Client Component.",
  );
}

function testRendersFiveBalancedFooterAreasWithoutDescriptions() {
  const markup = renderToStaticMarkup(<SiteFooter />);

  for (const heading of ["Kevixo", "Product", "Poker Tools", "Resources", "Company &amp; Legal"]) {
    assert(markup.includes(heading), `Expected Footer area: ${heading}.`);
  }

  assert(
    !markup.includes("Review a hand and get a clear coaching report."),
    "Expected redundant link descriptions to be removed.",
  );
  assert(
    markup.includes("© 2026 Kevixo. All rights reserved."),
    "Expected the compact copyright line.",
  );
}

function testKeepsProductHuntHiddenByDefault() {
  const previousValue = process.env.PRODUCT_HUNT_BADGE_ENABLED;

  try {
    delete process.env.PRODUCT_HUNT_BADGE_ENABLED;
    const markup = renderToStaticMarkup(<SiteFooter />);
    assert(
      !markup.includes("producthunt.com/products/kevixo"),
      "Expected Product Hunt to remain hidden with the default server configuration.",
    );
  } finally {
    if (previousValue === undefined) {
      delete process.env.PRODUCT_HUNT_BADGE_ENABLED;
    } else {
      process.env.PRODUCT_HUNT_BADGE_ENABLED = previousValue;
    }
  }
}

function testBalancesNavigationAndClarifiesGuideLinks() {
  const markup = renderToStaticMarkup(<SiteFooter />);
  const groups = Array.from(markup.matchAll(/<ul\b[^>]*>([\s\S]*?)<\/ul>/g), ([, inner]) => extractLinks(inner).length);
  assert.deepEqual(groups, [6, 6, 7, 5], "Navigation should be balanced across four columns.");
  assert.match(markup, /href="\/ai-poker-coach"[^>]*>AI Poker Coach \(Paused\)<\/a>/);
  assert.match(markup, /href="\/gto-poker-coach"[^>]*>GTO Poker Coach Guide<\/a>/);
}

function testOnlyRendersRealPromotionLinksBelowBrand() {
  const defaultMarkup = renderToStaticMarkup(<SiteFooter />);
  assert(!defaultMarkup.includes('aria-label="Kevixo promotions"'), "No empty promotions area when disabled.");
  const previousValue = process.env.PRODUCT_HUNT_BADGE_ENABLED;
  const previousNow = Date.now;
  const NativeDate = Date;
  const badgeLaunch = "2026-12-09T00:00:00.000Z";
  try {
    process.env.PRODUCT_HUNT_BADGE_ENABLED = "true";
    globalThis.Date = class extends NativeDate {
      constructor(value?: string | number) { super(value ?? badgeLaunch); }
    } as DateConstructor;
    const badgeMarkup = renderToStaticMarkup(<SiteFooter />);
    assert(badgeMarkup.includes(PRODUCT_HUNT_URL.replaceAll("&", "&amp;")));
    const featuredOnIndex = badgeMarkup.indexOf('aria-label="Featured on"');
    const footerNavigationIndex = badgeMarkup.indexOf('aria-label="Footer navigation"');
    assert(featuredOnIndex >= 0, "Expected the Featured on area when badges are available.");
    assert(
      featuredOnIndex < footerNavigationIndex,
      "Expected the Featured on area to remain below the brand and before Footer navigation.",
    );
  } finally {
    if (previousValue === undefined) delete process.env.PRODUCT_HUNT_BADGE_ENABLED;
    else process.env.PRODUCT_HUNT_BADGE_ENABLED = previousValue;
    globalThis.Date = NativeDate;
    assert.equal(Date.now, previousNow);
  }

  const validUrl = "https://example.org/partner";
  const hostless = "https:example.org";
  const invalidMarkup = renderToStaticMarkup(<SiteFooter promotionLinks={[{ label: "Invalid", href: "javascript:alert(1)" }]} />);
  assert(!invalidMarkup.includes('aria-label="Kevixo promotions"'));
  const markup = renderToStaticMarkup(<SiteFooter promotionLinks={[
    { label: "Real destination", href: validUrl },
    { label: "Invalid", href: hostless },
  ]} />);
  assert.match(markup, /href="https:\/\/example.org\/partner"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert(!markup.includes(hostless));
  assert(!markup.includes("<script"));
}

testKeepsEveryExistingFooterLink();
testRendersOfficialFeaturedBadgesBelowBrand();
testKeepsProductHuntClickTrackingInsideAClientBoundary();
testRendersFiveBalancedFooterAreasWithoutDescriptions();
testKeepsProductHuntHiddenByDefault();
testBalancesNavigationAndClarifiesGuideLinks();
testOnlyRendersRealPromotionLinksBelowBrand();

console.log("site footer tests passed");
