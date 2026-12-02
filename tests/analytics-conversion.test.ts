import assert from "node:assert/strict";
import {
  INTERNAL_TRAFFIC_COOKIE,
  buildAnalyticsEventParams,
  getAnalyticsContextFromCookieHeader,
  getAnalysisSource,
  getClarityTrafficType,
  getInternalTrafficCookieSettings,
  parseInternalTrafficToggle,
  shouldTrackReviewCompletion,
  shouldTrackReviewCompletionInStorage,
} from "../lib/analytics-context";
import { buildPurchaseMeasurementPayload } from "../lib/ga4-server";
import { createGoogleTagQueue } from "../lib/analytics";

function testQueuesGoogleTagCommandsInOfficialArgumentsFormat() {
  const dataLayer: unknown[] = [];
  const gtag = createGoogleTagQueue(dataLayer);

  gtag("event", "page_view", { page_path: "/?utm_source=chatgpt" });

  assert.equal(dataLayer.length, 1);
  assert.equal(Object.prototype.toString.call(dataLayer[0]), "[object Arguments]");
  assert.deepEqual(Array.from(dataLayer[0] as ArrayLike<unknown>), [
    "event",
    "page_view",
    { page_path: "/?utm_source=chatgpt" },
  ]);
}

function testReadsPersistentInternalTrafficBeforeAnalyticsStarts() {
  assert.deepEqual(
    getAnalyticsContextFromCookieHeader(
      `_ga=GA1.1.123456789.987654321; _ga_4QJ105MCSE=GS2.1.s1796100000$o2$g1$t1796100300$j60$l0$h0; ${INTERNAL_TRAFFIC_COOKIE}=1`,
    ),
    { clientId: "123456789.987654321", internalTraffic: true, sessionId: "1796100000" },
  );
  assert.deepEqual(getAnalyticsContextFromCookieHeader(""), {
    clientId: undefined,
    internalTraffic: false,
    sessionId: undefined,
  });
}

function testDeduplicatesCompletedReviewsAcrossRefreshes() {
  const values = new Map<string, string>();
  const firstTab = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
  const secondTab = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };

  assert.equal(shouldTrackReviewCompletionInStorage(firstTab, "review-1"), true);
  assert.equal(shouldTrackReviewCompletionInStorage(secondTab, "review-1"), false);
  assert.equal(shouldTrackReviewCompletionInStorage(secondTab, "review-2"), true);
}

function testAcceptsOnlyExplicitAdminToggleValues() {
  assert.equal(parseInternalTrafficToggle({ enabled: true }), true);
  assert.equal(parseInternalTrafficToggle({ enabled: false }), false);
  assert.equal(parseInternalTrafficToggle({ enabled: "true" }), null);
  assert.equal(parseInternalTrafficToggle({}), null);
}

function testCreatesRevocableAnalyticsOnlyCookie() {
  assert.deepEqual(getInternalTrafficCookieSettings(true), {
    httpOnly: false,
    maxAge: 31536000,
    name: INTERNAL_TRAFFIC_COOKIE,
    path: "/",
    sameSite: "lax",
    secure: true,
    value: "1",
  });
  assert.deepEqual(getInternalTrafficCookieSettings(false), {
    httpOnly: false,
    maxAge: 0,
    name: INTERNAL_TRAFFIC_COOKIE,
    path: "/",
    sameSite: "lax",
    secure: true,
    value: "",
  });
}

function testAddsInternalTrafficToEveryEventWithoutChangingAttribution() {
  assert.deepEqual(
    buildAnalyticsEventParams(
      { clientId: "123.456", internalTraffic: true },
      { page_path: "/?utm_source=producthunt&utm_medium=launch" },
    ),
    {
      page_path: "/?utm_source=producthunt&utm_medium=launch",
      traffic_type: "internal",
    },
  );
  assert.deepEqual(
    buildAnalyticsEventParams(
      { clientId: "123.456", internalTraffic: false },
      { page_path: "/?utm_source=producthunt" },
    ),
    { page_path: "/?utm_source=producthunt" },
  );
}

function testClassifiesBothInternalAndExternalClaritySessions() {
  assert.equal(getClarityTrafficType({ internalTraffic: true }), "internal");
  assert.equal(getClarityTrafficType({ internalTraffic: false }), "external");
}

function testDeduplicatesCompletedReviewsByStableReviewId() {
  const seen = new Set<string>();

  assert.equal(shouldTrackReviewCompletion(seen, "review-1"), true);
  assert.equal(shouldTrackReviewCompletion(seen, "review-1"), false);
  assert.equal(shouldTrackReviewCompletion(seen, "review-2"), true);
}

function testDistinguishesDemoFromSubmittedHands() {
  assert.equal(getAnalysisSource("river-bluff-catch"), "demo");
  assert.equal(getAnalysisSource(""), "user_hand");
}

function testBuildsPrivacySafeTrustedPurchasePayload() {
  assert.deepEqual(
    buildPurchaseMeasurementPayload({
      clientId: "123.456",
      currency: "USD",
      internalTraffic: true,
      sessionId: "1796100000",
      transactionId: "txn_123",
      value: 9.99,
    }),
    {
      client_id: "123.456",
      events: [{
        name: "purchase",
        params: {
          currency: "USD",
          engagement_time_msec: 1,
          items: [{ item_id: "kevixo_coach_monthly", item_name: "Kevixo Coach", price: 9.99, quantity: 1 }],
          session_id: "1796100000",
          traffic_type: "internal",
          transaction_id: "txn_123",
          value: 9.99,
        },
      }],
    },
  );
}

testReadsPersistentInternalTrafficBeforeAnalyticsStarts();
testCreatesRevocableAnalyticsOnlyCookie();
testAcceptsOnlyExplicitAdminToggleValues();
testAddsInternalTrafficToEveryEventWithoutChangingAttribution();
testClassifiesBothInternalAndExternalClaritySessions();
testDeduplicatesCompletedReviewsByStableReviewId();
testDistinguishesDemoFromSubmittedHands();
testBuildsPrivacySafeTrustedPurchasePayload();
testDeduplicatesCompletedReviewsAcrossRefreshes();
testQueuesGoogleTagCommandsInOfficialArgumentsFormat();

console.log("analytics conversion tests passed");
