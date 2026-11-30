import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GoogleAnalytics } from "@next/third-parties/google";

import {
  PRODUCT_HUNT_BADGE_IMAGE_URL,
  PRODUCT_HUNT_LAUNCH_AT,
  PRODUCT_HUNT_URL,
  isProductHuntBadgeVisible,
} from "../lib/product-hunt.ts";

test("keeps the badge hidden when the server flag is missing or not exactly true", () => {
  const afterLaunch = new Date("2026-12-08T08:01:01.000Z");

  assert.equal(isProductHuntBadgeVisible(undefined, afterLaunch), false);
  assert.equal(isProductHuntBadgeVisible("TRUE", afterLaunch), false);
  assert.equal(isProductHuntBadgeVisible(" true ", afterLaunch), false);
  assert.equal(isProductHuntBadgeVisible("false", afterLaunch), false);
});

test("keeps the badge hidden before the scheduled UTC launch", () => {
  assert.equal(
    isProductHuntBadgeVisible("true", new Date("2026-12-08T08:00:59.999Z")),
    false,
  );
});

test("shows the badge at the scheduled UTC launch when explicitly enabled", () => {
  assert.equal(PRODUCT_HUNT_LAUNCH_AT, "2026-12-08T08:01:00.000Z");
  assert.equal(
    isProductHuntBadgeVisible("true", new Date("2026-12-08T08:01:00.000Z")),
    true,
  );
});

test("rejects invalid dates instead of exposing the badge", () => {
  assert.equal(isProductHuntBadgeVisible("true", new Date("invalid")), false);
});

test("uses the official post, dark badge, and complete campaign link", () => {
  const link = new URL(PRODUCT_HUNT_URL);
  const image = new URL(PRODUCT_HUNT_BADGE_IMAGE_URL);

  assert.equal(link.origin, "https://www.producthunt.com");
  assert.equal(link.pathname, "/products/kevixo");
  assert.equal(link.searchParams.get("embed"), "true");
  assert.equal(link.searchParams.get("utm_source"), "badge-featured");
  assert.equal(link.searchParams.get("utm_medium"), "badge");
  assert.equal(link.searchParams.get("utm_campaign"), "badge-kevixo");
  assert.equal(image.origin, "https://api.producthunt.com");
  assert.equal(image.searchParams.get("post_id"), "1337299");
  assert.equal(image.searchParams.get("theme"), "dark");
});

test("sends the existing GA4 event contract for a badge click", async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousWindow = globalThis.window;

  try {
    process.env.NODE_ENV = "production";
    renderToStaticMarkup(React.createElement(GoogleAnalytics, { gaId: "G-TEST" }));
    globalThis.window = { dataLayer: [] };

    const { trackProductHuntBadgeClick } = await import("../lib/analytics.ts");
    trackProductHuntBadgeClick();

    assert.equal(globalThis.window.dataLayer.length, 1);
    assert.deepEqual(Array.from(globalThis.window.dataLayer[0]), [
      "event",
      "product_hunt_badge_click",
      { placement: "site_footer" },
    ]);
  } finally {
    process.env.NODE_ENV = previousNodeEnv;
    globalThis.window = previousWindow;
  }
});
