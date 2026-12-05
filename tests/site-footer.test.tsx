import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SiteFooter } from "../components/site-footer";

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

  assert.deepEqual(
    extractLinks(markup).sort(),
    [...expectedLinks].sort(),
    "Expected the Footer redesign to preserve the complete link set.",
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

testKeepsEveryExistingFooterLink();
testRendersFiveBalancedFooterAreasWithoutDescriptions();
testKeepsProductHuntHiddenByDefault();

console.log("site footer tests passed");
